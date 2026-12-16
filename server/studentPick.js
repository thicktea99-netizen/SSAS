import crypto from 'node:crypto'
import { inTransaction } from './db.js'
import { logAction } from './activity.js'

// Choose one supervisor at random, weighted by how many places each has left
function drawSupervisor(options) {
  const total = options.reduce((sum, option) => sum + option.remaining, 0)
  let point = crypto.randomInt(total)
  for (const option of options) {
    if (point < option.remaining) return option
    point -= option.remaining
  }
  return options[options.length - 1]
}

// POST /api/pick/:token/pick   (needs requireStudent first)
// The student taps a face-down card. The SERVER chooses a random free number
// and a random supervisor, so the card tapped makes no difference.
export async function pickNumber(req, res) {
  const { student } = req
  const batchId = req.batch.id

  try {
    const outcome = await inTransaction(async (client) => {
      // Lock the batch: simultaneous picks are handled one after another
      const batchResult = await client.query(
        'select status, is_active, link_enabled from batches where id = $1 for update',
        [batchId]
      )
      const batch = batchResult.rows[0]
      if (!batch || !batch.is_active || !batch.link_enabled || batch.status !== 'Shuffled') {
        return { code: 403, message: 'This link is not valid any more. Please ask for the current link.' }
      }

      const already = await client.query(
        "select 1 from slots where batch_id = $1 and student_id = $2 and status = 'Picked'",
        [batchId, student.id]
      )
      if (already.rowCount > 0) return { code: 409, message: 'You have already picked a number.' }

      // A random free number
      const freeResult = await client.query(
        "select id, number from slots where batch_id = $1 and status = 'Available' for update",
        [batchId]
      )
      const free = freeResult.rows
      if (free.length === 0) {
        return { code: 409, message: 'There are no cards left. Please tell an admin.' }
      }
      const slot = free[crypto.randomInt(free.length)]

      // Supervisors still holding free places (capacity minus students already given)
      const remainingResult = await client.query(
        `select bs.id,
                bs.capacity - count(sl.id) filter (where sl.status = 'Picked') as remaining
         from batch_supervisors bs
         left join slots sl on sl.batch_supervisor_id = bs.id
         where bs.batch_id = $1 and bs.capacity > 0 and not bs.dropped_out
         group by bs.id, bs.capacity`,
        [batchId]
      )
      const options = remainingResult.rows
        .map((row) => ({ id: row.id, remaining: Number(row.remaining) }))
        .filter((row) => row.remaining > 0)

      if (options.length === 0) {
        return { code: 500, message: 'No supervisor places are left. Please tell an admin.' }
      }

      const chosen = drawSupervisor(options)

      await client.query(
        `update slots
         set status = 'Picked', student_id = $1, batch_supervisor_id = $2, picked_at = now()
         where id = $3`,
        [student.id, chosen.id, slot.id]
      )

      return { code: 200, number: slot.number }
    })

    if (outcome.code !== 200) return res.status(outcome.code).json({ message: outcome.message })

    await logAction(
      'Student picked',
      `${student.student_id} (${student.full_name}) drew #${outcome.number}`,
      null,
      batchId
    )
    res.json({ ok: true, number: outcome.number })
  } catch (error) {
    // The database's own rule: one picked number per student
    if (error.code === '23505') {
      return res.status(409).json({ message: 'You have already picked a number.' })
    }
    console.error('Pick failed:', error.message)
    res.status(500).json({ message: 'Something went wrong. Please try again.' })
  }
}