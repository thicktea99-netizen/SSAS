import { query } from './db.js'

const isEmail = (value) =>
  typeof value === 'string' && value.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

// Write an entry to the activity log (never stops the main action if it fails)
async function logAction(action, details, adminEmail) {
  try {
    await query(
      'insert into activity_log (action, details, admin_email) values ($1, $2, $3)',
      [action, details, adminEmail]
    )
  } catch (error) {
    console.error('Could not write activity log:', error.message)
  }
}

// GET /api/admins
export async function listAdmins(req, res) {
  try {
    const result = await query(
      'select id, email, role, created_at from admins order by role desc, lower(email)'
    )
    res.json(result.rows)
  } catch (error) {
    console.error('List admins failed:', error.message)
    res.status(500).json({ message: 'Could not load the admin list.' })
  }
}

// POST /api/admins   body: { email }
export async function addAdmin(req, res) {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  if (!isEmail(email)) {
    return res.status(400).json({ message: 'Please enter a valid email address.' })
  }

  try {
    const result = await query(
      "insert into admins (email, role) values ($1, 'admin') returning id, email, role, created_at",
      [email]
    )
    await logAction('Admin added', email, req.admin.email)
    res.status(201).json(result.rows[0])
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'This email is already an admin.' })
    }
    console.error('Add admin failed:', error.message)
    res.status(500).json({ message: 'Could not add the admin.' })
  }
}

// DELETE /api/admins/:id
export async function removeAdmin(req, res) {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) {
    return res.status(400).json({ message: 'Invalid admin.' })
  }

  try {
    const found = await query('select id, email, role from admins where id = $1', [id])
    const target = found.rows[0]
    if (!target) return res.status(404).json({ message: 'Admin not found.' })

    if (target.role === 'root') {
      return res.status(400).json({ message: 'The root admin cannot be removed.' })
    }
    if (target.id === req.admin.id) {
      return res.status(400).json({ message: 'You cannot remove yourself.' })
    }

    await query('delete from admins where id = $1', [id])
    await logAction('Admin removed', target.email, req.admin.email)
    res.json({ message: 'Admin removed successfully.' })
  } catch (error) {
    console.error('Remove admin failed:', error.message)
    res.status(500).json({ message: 'Could not remove the admin.' })
  }
}