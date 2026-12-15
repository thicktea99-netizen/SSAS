import ExcelJS from 'exceljs'
import { parse } from 'csv-parse/sync'
import multer from 'multer'
import { inTransaction, query } from './db.js'
import { logAction } from './activity.js'
import { normalizeStudentId, isValidStudentId, cleanName, isValidName } from './students.js'

const MAX_BYTES = 2 * 1024 * 1024 // 2 MB
const MAX_ROWS = 2000
const MAX_COLUMNS = 50

const ID_HEADINGS = ['studentid', 'id', 'indexnumber']
const NAME_HEADINGS = ['studentname', 'fullname', 'name']

const LOCKED_MESSAGE = 'Students can only be imported while the batch is in Setup, before the shuffle.'

// Errors we want to show to the admin as they are
class ImportError extends Error {}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
})

// Receives the file and turns upload errors into friendly messages
export function receiveImportFile(req, res, next) {
  upload.single('file')(req, res, (error) => {
    if (!error) return next()
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'The file must be 2 MB or smaller.' })
    }
    console.error('Import upload error:', error.message)
    res.status(400).json({ message: 'Could not read the uploaded file.' })
  })
}

const readId = (value) => {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// Work out the REAL kind of file from its first bytes, not from its name
function detectFileKind(buffer) {
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    return 'xlsx'
  }
  const oldExcel = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(oldExcel)) return 'xls'
  if (!buffer.includes(0)) return 'csv' // plain text has no zero bytes
  return null
}

// Turn the file into a list of rows, each a list of text cells.
// Row number = position in the list + 1, so it matches what the admin sees.
async function readRows(file) {
  const kind = detectFileKind(file.buffer)

  if (kind === 'xls') {
    throw new ImportError('This is an old .xls file. Open it in Excel and save it as .xlsx or CSV, then try again.')
  }
  if (!kind) {
    throw new ImportError('Please upload an Excel (.xlsx) or CSV file.')
  }

  if (kind === 'csv') {
    try {
      return parse(file.buffer, { bom: true, relax_column_count: true, trim: true })
    } catch {
      throw new ImportError('The CSV file could not be read. Save it as CSV (UTF-8) and try again.')
    }
  }

  // Excel
  let sheet
  try {
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(file.buffer)
    sheet = workbook.worksheets[0]
  } catch {
    throw new ImportError('The Excel file could not be read. Make sure it is a valid .xlsx file.')
  }
  if (!sheet) throw new ImportError('The Excel file has no sheets.')
  if (sheet.rowCount > MAX_ROWS + 50) {
    throw new ImportError(`The file has too many rows. The limit is ${MAX_ROWS} students per import.`)
  }

  const columns = Math.min(sheet.columnCount, MAX_COLUMNS)
  const rows = []
  for (let r = 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r)
    const cells = []
    for (let c = 1; c <= columns; c++) cells.push(String(row.getCell(c).text ?? '').trim())
    rows.push(cells)
  }
  return rows
}

const squash = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

// Find the heading row and the two columns we need
function findColumns(rows) {
  const headerIndex = rows.findIndex((cells) => cells.some((cell) => String(cell ?? '').trim() !== ''))
  if (headerIndex === -1) throw new ImportError('The file is empty.')

  const headers = rows[headerIndex].map(squash)
  const idColumn = headers.findIndex((h) => ID_HEADINGS.includes(h))
  const nameColumn = headers.findIndex((h) => NAME_HEADINGS.includes(h))

  if (idColumn === -1 || nameColumn === -1) {
    throw new ImportError('The first row must have the headings "Student ID" and "Student Name".')
  }
  return { headerIndex, idColumn, nameColumn }
}

// Sort every row into: to add, duplicates, or problems
function classify(rows, existingIds) {
  const { headerIndex, idColumn, nameColumn } = findColumns(rows)

  const dataRows = rows.slice(headerIndex + 1)
  if (dataRows.length > MAX_ROWS + 50) {
    throw new ImportError(`The file has too many rows. The limit is ${MAX_ROWS} students per import.`)
  }

  const toAdd = []
  const duplicates = []
  const problems = []
  const seen = new Map() // student id -> first row it appeared on

  dataRows.forEach((cells, offset) => {
    const row = headerIndex + 2 + offset // spreadsheet row number
    const rawId = String(cells[idColumn] ?? '').trim()
    const rawName = String(cells[nameColumn] ?? '').trim()
    if (!rawId && !rawName) return // blank row

    const studentId = normalizeStudentId(rawId)
    const fullName = cleanName(rawName)

    if (!isValidStudentId(studentId)) {
      problems.push({ row, studentId: rawId, fullName: rawName, reason: 'The Student ID must be 4 to 30 letters or digits.' })
    } else if (!isValidName(fullName)) {
      problems.push({ row, studentId, fullName: rawName, reason: 'The name must be between 2 and 150 characters.' })
    } else if (existingIds.has(studentId)) {
      duplicates.push({ row, studentId, fullName, reason: 'Already in this batch.' })
    } else if (seen.has(studentId)) {
      duplicates.push({ row, studentId, fullName, reason: `Repeated in the file (first on row ${seen.get(studentId)}).` })
    } else {
      seen.set(studentId, row)
      toAdd.push({ row, studentId, fullName })
    }
  })

  if (toAdd.length + duplicates.length + problems.length > MAX_ROWS) {
    throw new ImportError(`The file has too many students. The limit is ${MAX_ROWS} per import.`)
  }

  return { toAdd, duplicates, problems }
}

function handleFailure(error, res, label) {
  if (error instanceof ImportError) return res.status(400).json({ message: error.message })
  console.error(`${label} failed:`, error.message)
  res.status(500).json({ message: 'Something went wrong during the import.' })
}

// POST /api/batches/:id/students/import
// Checks the file and shows what WOULD happen. Nothing is saved.
export async function previewImport(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })
  if (!req.file) return res.status(400).json({ message: 'Please choose a file to import.' })

  try {
    const batchResult = await query('select status from batches where id = $1', [batchId])
    const batch = batchResult.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })
    if (batch.status !== 'Setup') return res.status(400).json({ message: LOCKED_MESSAGE })

    const rows = await readRows(req.file)
    const existing = await query('select student_id from students where batch_id = $1', [batchId])
    const existingIds = new Set(existing.rows.map((row) => row.student_id))

    const { toAdd, duplicates, problems } = classify(rows, existingIds)
    res.json({ toAdd, duplicates, problems })
  } catch (error) {
    handleFailure(error, res, 'Import preview')
  }
}

// POST /api/batches/:id/students/import/confirm
// Reads the file again, re-checks everything, and saves the new students
// in one all-or-nothing step.
export async function confirmImport(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })
  if (!req.file) return res.status(400).json({ message: 'Please choose a file to import.' })

  try {
    const rows = await readRows(req.file)

    const outcome = await inTransaction(async (client) => {
      const found = await client.query('select status from batches where id = $1 for update', [batchId])
      const batch = found.rows[0]
      if (!batch) return { code: 404, message: 'Batch not found.' }
      if (batch.status !== 'Setup') return { code: 400, message: LOCKED_MESSAGE }

      const existing = await client.query('select student_id from students where batch_id = $1', [batchId])
      const existingIds = new Set(existing.rows.map((row) => row.student_id))

      const { toAdd, duplicates, problems } = classify(rows, existingIds)

      let added = 0
      if (toAdd.length > 0) {
        const inserted = await client.query(
          `insert into students (batch_id, student_id, full_name)
           select $1::bigint, t.student_id, t.full_name
           from unnest($2::text[], $3::text[]) as t(student_id, full_name)
           on conflict (batch_id, student_id) do nothing
           returning id`,
          [batchId, toAdd.map((s) => s.studentId), toAdd.map((s) => s.fullName)]
        )
        added = inserted.rowCount
      }

      return { code: 200, added, duplicates: duplicates.length, problems: problems.length }
    })

    if (outcome.code !== 200) return res.status(outcome.code).json({ message: outcome.message })

    await logAction(
      'Students imported',
      `${outcome.added} added, ${outcome.duplicates} duplicates skipped, ${outcome.problems} problem rows skipped`,
      req.admin.email,
      batchId
    )
    res.json({ added: outcome.added, duplicates: outcome.duplicates, problems: outcome.problems })
  } catch (error) {
    handleFailure(error, res, 'Import confirm')
  }
}