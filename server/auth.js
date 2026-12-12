import { query } from './db.js'
import { supabase } from './supabase.js'

// Look up an email in the admin list (case-insensitive)
export async function findAdmin(email) {
  const result = await query(
    'select id, email, role from admins where lower(email) = lower($1)',
    [email]
  )
  return result.rows[0] ?? null
}

// GUARD: runs before any admin-only address.
// Checks the Google login token AND that the email is still on the admin list.
export async function requireAdmin(req, res, next) {
  try {
    const header = req.headers.authorization ?? ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : null
    if (!token) return res.status(401).json({ message: 'Please sign in.' })

    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data?.user?.email) {
      return res.status(401).json({ message: 'Your session has expired. Please sign in again.' })
    }

    const admin = await findAdmin(data.user.email)
    if (!admin) return res.status(403).json({ message: 'You do not have access.' })

    req.admin = admin
    next()
  } catch (error) {
    console.error('Auth check failed:', error.message)
    res.status(500).json({ message: 'Something went wrong. Please try again.' })
  }
}

// GUARD: only the root admin gets through (use after requireAdmin)
export function requireRoot(req, res, next) {
  if (req.admin?.role !== 'root') {
    return res.status(403).json({ message: 'Only the root admin can do this.' })
  }
  next()
}