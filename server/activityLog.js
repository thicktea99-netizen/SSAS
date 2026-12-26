import { query } from './db.js'

const PAGE_SIZE = 50

// GET /api/activity?search=...&batchId=...&before=...
// Read-only. Newest first. "before" is the id of the last entry already shown.
export async function listActivity(req, res) {
  const search = String(req.query.search ?? '').trim().slice(0, 100)
  const batchId = Number(req.query.batchId)
  const before = Number(req.query.before)

  const conditions = []
  const params = []

  if (Number.isInteger(batchId) && batchId > 0) {
    params.push(batchId)
    conditions.push(`a.batch_id = $${params.length}`)
  }
  if (Number.isInteger(before) && before > 0) {
    params.push(before)
    conditions.push(`a.id < $${params.length}`)
  }
  if (search) {
    // Escape the characters that have a special meaning in a search pattern
    params.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`)
    const slot = `$${params.length}`
    conditions.push(
      `(a.action ilike ${slot} or a.details ilike ${slot} or a.admin_email ilike ${slot} or b.name ilike ${slot})`
    )
  }

  const where = conditions.length > 0 ? `where ${conditions.join(' and ')}` : ''
  params.push(PAGE_SIZE + 1) // one extra row tells us whether there is more to load

  try {
    const result = await query(
      `select a.id, a.action, a.details, a.admin_email, a.created_at, b.name as batch_name
       from activity_log a
       left join batches b on b.id = a.batch_id
       ${where}
       order by a.id desc
       limit $${params.length}`,
      params
    )

    const hasMore = result.rows.length > PAGE_SIZE
    const entries = result.rows.slice(0, PAGE_SIZE).map((row) => ({
      id: row.id,
      action: row.action,
      details: row.details,
      by: row.admin_email,
      at: row.created_at,
      batch: row.batch_name,
    }))

    res.json({ entries, hasMore })
  } catch (error) {
    console.error('List activity failed:', error.message)
    res.status(500).json({ message: 'Could not load the activity log.' })
  }
}