import { query } from './db.js'
import { logAction } from './activity.js'

const readId = (value) => {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// Student IDs are stored in capitals with no spaces, so "sohaohs220001 "
// and "SOHAOHS220001" are the same student.
export const normalizeStudentId = (value) => String(value ?? '').replace(/\s+/g, '').toUpperCase()

export const isValidStudentId = (id) => /^[A-Z0-9]{4,30}$/.test(id)

export const cleanName = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

export const isValidName = (name) => name.length >= 2 && name.length <= 150

const ID_PROBLEM = 'The Student ID must be 4 to 30 letters or digits, with no spaces or symbols.'
const NAME_PROBLEM = 'The name must be between 2 and 150 characters.'
const LOCKED_MESSAGE = 'The student list can only change while the batch is in Setup, before the shuffle.'

// GET /api/batches/:id/students
export async function listStudents(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const batchResult = await query('select id, name, status from batches where id = $1', [batchId])
    const batch = batchResult.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })

    const students = await query(
      `select id, student_id, full_name
       from students
       where batch_id = $1
       order by lower(full_name), student_id`,
      [batchId]
    )

    res.json({
      batch: { id: batch.id, name: batch.name, status: batch.status, editable: batch.status === 'Setup' },
      students: students.rows,
    })
  } catch (error) {
    console.error('List students failed:', error.message)
    res.status(500).json({ message: 'Could not load the students.' })
  }
}

// POST /api/batches/:id/students   body: { studentId, fullName }
export async function addStudent(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  const studentId = normalizeStudentId(req.body?.studentId)
  const fullName = cleanName(req.body?.fullName)
  if (!isValidStudentId(studentId)) return res.status(400).json({ message: ID_PROBLEM })
  if (!isValidName(fullName)) return res.status(400).json({ message: NAME_PROBLEM })

  try {
    const batchResult = await query('select status from batches where id = $1', [batchId])
    const batch = batchResult.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })
    if (batch.status !== 'Setup') return res.status(400).json({ message: LOCKED_MESSAGE })

    const result = await query(
      `insert into students (batch_id, student_id, full_name)
       values ($1, $2, $3)
       returning id, student_id, full_name`,
      [batchId, studentId, fullName]
    )
    await logAction('Student added', `${studentId} (${fullName})`, req.admin.email, batchId)
    res.status(201).json(result.rows[0])
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'A student with this ID is already in the batch.' })
    }
    console.error('Add student failed:', error.message)
    res.status(500).json({ message: 'Could not add the student.' })
  }
}

// PUT /api/students/:id   body: { studentId, fullName }
export async function updateStudent(req, res) {
  const id = readId(req.params.id)
  if (!id) return res.status(400).json({ message: 'Invalid student.' })

  const studentId = normalizeStudentId(req.body?.studentId)
  const fullName = cleanName(req.body?.fullName)
  if (!isValidStudentId(studentId)) return res.status(400).json({ message: ID_PROBLEM })
  if (!isValidName(fullName)) return res.status(400).json({ message: NAME_PROBLEM })

  try {
    const found = await query(
      `select s.batch_id, s.student_id, s.full_name, b.status
       from students s join batches b on b.id = s.batch_id
       where s.id = $1`,
      [id]
    )
    const student = found.rows[0]
    if (!student) return res.status(404).json({ message: 'Student not found.' })
    if (student.status !== 'Setup') return res.status(400).json({ message: LOCKED_MESSAGE })

    const result = await query(
      `update students set student_id = $1, full_name = $2
       where id = $3
       returning id, student_id, full_name`,
      [studentId, fullName, id]
    )
    await logAction(
      'Student edited',
      `${student.student_id} -> ${studentId} (${fullName})`,
      req.admin.email,
      student.batch_id
    )
    res.json(result.rows[0])
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'Another student in this batch already has this ID.' })
    }
    console.error('Update student failed:', error.message)
    res.status(500).json({ message: 'Could not save the student.' })
  }
}

// DELETE /api/students/:id
export async function removeStudent(req, res) {
  const id = readId(req.params.id)
  if (!id) return res.status(400).json({ message: 'Invalid student.' })

  try {
    const found = await query(
      `select s.batch_id, s.student_id, s.full_name, b.status
       from students s join batches b on b.id = s.batch_id
       where s.id = $1`,
      [id]
    )
    const student = found.rows[0]
    if (!student) return res.status(404).json({ message: 'Student not found.' })
    if (student.status !== 'Setup') return res.status(400).json({ message: LOCKED_MESSAGE })

    await query('delete from students where id = $1', [id])
    await logAction('Student removed', `${student.student_id} (${student.full_name})`, req.admin.email, student.batch_id)
    res.json({ message: 'The student was removed.' })
  } catch (error) {
    console.error('Remove student failed:', error.message)
    res.status(500).json({ message: 'Could not remove the student.' })
  }
}