import { query } from './db.js'
import { logAction } from './activity.js'

const isEmail = (value) =>
  typeof value === 'string' && value.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

// Clean and check the fields sent from the form.
// Returns { error } or { values }.
function readFields(body) {
  const fullName = String(body?.fullName ?? '').trim()
  const department = String(body?.department ?? '').trim()
  const email = String(body?.email ?? '').trim().toLowerCase()
  const phone = String(body?.phone ?? '').trim()

  if (fullName.length < 2 || fullName.length > 150) {
    return { error: 'The name must be between 2 and 150 characters.' }
  }
  if (department.length > 150) return { error: 'The department is too long.' }
  if (email && !isEmail(email)) return { error: 'Please enter a valid email address.' }
  if (phone.length > 40) return { error: 'The phone number is too long.' }

  return {
    values: {
      fullName,
      department: department || null,
      email: email || null,
      phone: phone || null,
    },
  }
}

// GET /api/supervisors?archived=true
export async function listSupervisors(req, res) {
  const archived = req.query.archived === 'true'
  try {
    const result = await query(
      `select id, full_name, department, email, phone, archived
       from supervisors
       where archived = $1
       order by lower(full_name)`,
      [archived]
    )
    res.json(result.rows)
  } catch (error) {
    console.error('List supervisors failed:', error.message)
    res.status(500).json({ message: 'Could not load the supervisors.' })
  }
}

// POST /api/supervisors
export async function addSupervisor(req, res) {
  const { error, values } = readFields(req.body)
  if (error) return res.status(400).json({ message: error })

  try {
    const result = await query(
      `insert into supervisors (full_name, department, email, phone)
       values ($1, $2, $3, $4)
       returning id, full_name, department, email, phone, archived`,
      [values.fullName, values.department, values.email, values.phone]
    )
    await logAction('Supervisor added', values.fullName, req.admin.email)
    res.status(201).json(result.rows[0])
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Another supervisor already uses this email.' })
    }
    console.error('Add supervisor failed:', err.message)
    res.status(500).json({ message: 'Could not add the supervisor.' })
  }
}

// PUT /api/supervisors/:id
export async function updateSupervisor(req, res) {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid supervisor.' })

  const { error, values } = readFields(req.body)
  if (error) return res.status(400).json({ message: error })

  try {
    const result = await query(
      `update supervisors
       set full_name = $1, department = $2, email = $3, phone = $4
       where id = $5
       returning id, full_name, department, email, phone, archived`,
      [values.fullName, values.department, values.email, values.phone, id]
    )
    if (!result.rows[0]) return res.status(404).json({ message: 'Supervisor not found.' })
    await logAction('Supervisor edited', values.fullName, req.admin.email)
    res.json(result.rows[0])
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Another supervisor already uses this email.' })
    }
    console.error('Update supervisor failed:', err.message)
    res.status(500).json({ message: 'Could not save the supervisor.' })
  }
}

// Shared by archive and restore
async function setArchived(req, res, archived) {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid supervisor.' })

  try {
    const result = await query(
      'update supervisors set archived = $1 where id = $2 returning full_name',
      [archived, id]
    )
    if (!result.rows[0]) return res.status(404).json({ message: 'Supervisor not found.' })
    await logAction(
      archived ? 'Supervisor archived' : 'Supervisor restored',
      result.rows[0].full_name,
      req.admin.email
    )
    res.json({ message: archived ? 'Supervisor archived.' : 'Supervisor restored.' })
  } catch (error) {
    console.error('Archive supervisor failed:', error.message)
    res.status(500).json({ message: 'Could not update the supervisor.' })
  }
}

// POST /api/supervisors/:id/archive and /restore
export const archiveSupervisor = (req, res) => setArchived(req, res, true)
export const restoreSupervisor = (req, res) => setArchived(req, res, false)