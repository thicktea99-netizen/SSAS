import ExcelJS from 'exceljs'
import { query } from './db.js'
import { logAction } from './activity.js'

const readId = (value) => {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// Spreadsheet programs can treat text starting with = + - @ as a formula.
// A leading apostrophe makes sure it is always shown as plain text.
function safe(value) {
  if (value === null || value === undefined) return ''
  const text = String(value)
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
}

const header = (row) => {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B5D3B' } }
  row.alignment = { vertical: 'middle' }
}

// GET /api/batches/:id/export
export async function exportResults(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const batchResult = await query('select name from batches where id = $1', [batchId])
    const batch = batchResult.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })

    const studentRows = await query(
      `select s.student_id, s.full_name, sl.number, sl.picked_at,
              sup.full_name as supervisor, sup.department
       from students s
       left join slots sl
         on sl.student_id = s.id and sl.batch_id = s.batch_id and sl.status = 'Picked'
       left join batch_supervisors bs on bs.id = sl.batch_supervisor_id
       left join supervisors sup on sup.id = bs.supervisor_id
       where s.batch_id = $1
       order by lower(s.full_name), s.student_id`,
      [batchId]
    )

    const supervisorRows = await query(
      `select bs.id, sup.full_name, sup.department
       from batch_supervisors bs
       join supervisors sup on sup.id = bs.supervisor_id
       where bs.batch_id = $1
       order by lower(sup.full_name)`,
      [batchId]
    )

    const assignedRows = await query(
      `select sl.batch_supervisor_id, sl.number, s.student_id, s.full_name
       from slots sl
       join students s on s.id = sl.student_id
       where sl.batch_id = $1 and sl.status = 'Picked'
       order by lower(s.full_name), s.student_id`,
      [batchId]
    )

    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'SSAS'
    workbook.created = new Date()

    // Sheet 1: every student
    const all = workbook.addWorksheet('Allocations', { views: [{ state: 'frozen', ySplit: 1 }] })
    all.columns = [
      { header: 'Student ID', key: 'studentId', width: 18 },
      { header: 'Full name', key: 'fullName', width: 34 },
      { header: 'Number', key: 'number', width: 10 },
      { header: 'Supervisor', key: 'supervisor', width: 32 },
      { header: 'Department', key: 'department', width: 28 },
      { header: 'Picked at', key: 'pickedAt', width: 20 },
    ]
    header(all.getRow(1))
    for (const row of studentRows.rows) {
      all.addRow({
        studentId: safe(row.student_id),
        fullName: safe(row.full_name),
        number: row.number ?? '',
        supervisor: safe(row.supervisor),
        department: safe(row.department),
        pickedAt: row.picked_at ?? '',
      })
    }
    all.getColumn('pickedAt').numFmt = 'dd mmm yyyy hh:mm'
    all.autoFilter = { from: 'A1', to: 'F1' }

    // Sheet 2: each supervisor with their students
    const by = workbook.addWorksheet('By supervisor')
    by.columns = [
      { key: 'a', width: 8 },
      { key: 'b', width: 18 },
      { key: 'c', width: 34 },
      { key: 'd', width: 10 },
    ]

    for (const sup of supervisorRows.rows) {
      const students = assignedRows.rows.filter((row) => row.batch_supervisor_id === sup.id)

      const title = by.addRow([safe(sup.full_name)])
      title.font = { bold: true, size: 13, color: { argb: 'FF0B5D3B' } }
      const subtitle = [sup.department ? safe(sup.department) : null, `${students.length} student${students.length === 1 ? '' : 's'}`]
        .filter(Boolean)
        .join(' · ')
      by.addRow([subtitle]).font = { italic: true, color: { argb: 'FF6B7280' } }

      header(by.addRow(['No.', 'Student ID', 'Full name', 'Number']))
      students.forEach((row, index) => {
        by.addRow([index + 1, safe(row.student_id), safe(row.full_name), row.number])
      })
      if (students.length === 0) by.addRow(['', 'No students assigned', '', ''])
      by.addRow([])
    }

    const buffer = await workbook.xlsx.writeBuffer()

    const fileName = `${batch.name.replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '_') || 'batch'}_results.xlsx`
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
    res.send(Buffer.from(buffer))

    await logAction('Results exported', `${batch.name}: ${studentRows.rows.length} students`, req.admin.email, batchId)
  } catch (error) {
    console.error('Export failed:', error.message)
    if (!res.headersSent) res.status(500).json({ message: 'Could not create the Excel file.' })
  }
}