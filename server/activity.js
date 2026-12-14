import { query } from './db.js'

// Write an entry to the activity log.
// It never stops the main action if the log itself fails.
export async function logAction(action, details, adminEmail, batchId = null) {
  try {
    await query(
      'insert into activity_log (action, details, admin_email, batch_id) values ($1, $2, $3, $4)',
      [action, details, adminEmail, batchId]
    )
  } catch (error) {
    console.error('Could not write activity log:', error.message)
  }
}