import { inTransaction, query } from './db.js'
import { logAction } from './activity.js'

const readId = (value) => {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// The numbers the checklist needs. "run" is either query or a transaction's client.
async function loadStats(run, batchId) {
  const result = await run(
    `select
       (select count(*)::int from students where batch_id = $1) as students,
       (select count(*)::int from batch_supervisors
          where batch_id = $1 and capacity > 0 and not dropped_out) as supervisors,
       (select coalesce(sum(capacity), 0)::int from batch_supervisors
          where batch_id = $1 and capacity > 0 and not dropped_out) as capacity,
       (select count(*)::int from slots where batch_id = $1) as slots,
       (select count(*)::int from slots where batch_id = $1 and status = 'Picked') as picked`,
    [batchId]
  )
  return result.rows[0]
}

// Everything that stops the shuffle right now (an empty list means it can run)
function shuffleProblems(batch, stats) {
  const problems = []
  if (batch.status === 'Closed') {
    problems.push('This batch is closed.')
    return problems
  }
  if (!batch.is_active) {
    problems.push('This batch is not the active batch. Make it active on the Batches page first.')
  }
  if (stats.slots > 0) problems.push('This batch already has numbers.')
  if (stats.students === 0) problems.push('Add students to this batch first.')
  if (stats.supervisors === 0) {
    problems.push('Choose at least one supervisor with a capacity above 0.')
  } else if (stats.capacity < stats.students) {
    problems.push(
      `Total capacity (${stats.capacity}) is below the number of students (${stats.students}). Raise the capacities first.`
    )
  }
  return problems
}

// GET /api/batches/:id/draw
export async function getDraw(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const found = await query(
      'select id, name, status, is_active, shuffled_at from batches where id = $1',
      [batchId]
    )
    const batch = found.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })

    const stats = await loadStats(query, batchId)
    const problems = batch.status === 'Setup' ? shuffleProblems(batch, stats) : []

    res.json({
      batch: {
        id: batch.id,
        name: batch.name,
        status: batch.status,
        isActive: batch.is_active,
        shuffledAt: batch.shuffled_at,
      },
      students: stats.students,
      supervisors: stats.supervisors,
      totalCapacity: stats.capacity,
      slots: stats.slots,
      picked: stats.picked,
      canShuffle: batch.status === 'Setup' && problems.length === 0,
      problems,
    })
  } catch (error) {
    console.error('Get draw failed:', error.message)
    res.status(500).json({ message: 'Could not load the draw details.' })
  }
}

// POST /api/batches/:id/shuffle
// Creates the numbered cards and locks the batch. The supervisor behind each
// number is NOT stored here: it is drawn at the moment a student picks.
export async function runShuffle(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const outcome = await inTransaction(async (client) => {
      const run = (sql, params) => client.query(sql, params)

      // Lock the batch row, so a second press at the same moment has to wait
      const found = await run(
        'select name, status, is_active from batches where id = $1 for update',
        [batchId]
      )
      const batch = found.rows[0]
      if (!batch) return { code: 404, message: 'Batch not found.' }
      if (batch.status !== 'Setup') {
        return { code: 409, message: 'This batch has already been shuffled or closed. A second shuffle is not allowed.' }
      }

      const stats = await loadStats(run, batchId)
      const problems = shuffleProblems(batch, stats)
      if (problems.length > 0) return { code: 400, message: problems[0] }

      await run(
        `insert into slots (batch_id, number, status)
         select $1::bigint, n, 'Available' from generate_series(1, $2::int) as n`,
        [batchId, stats.students]
      )
      await run("update batches set status = 'Shuffled', shuffled_at = now() where id = $1", [batchId])

      return { code: 200, stats }
    })

    if (outcome.code !== 200) return res.status(outcome.code).json({ message: outcome.message })

    const { stats } = outcome
    await logAction(
      'Shuffle locked',
      `${stats.students} numbers, ${stats.supervisors} supervisors, total capacity ${stats.capacity}`,
      req.admin.email,
      batchId
    )
    res.json({ message: 'The shuffle is done and the batch is locked.', numbers: stats.students })
  } catch (error) {
    console.error('Shuffle failed:', error.message)
    res.status(500).json({ message: 'Could not run the shuffle.' })
  }
}

// POST /api/batches/:id/reset-shuffle   body: { confirmName }
export async function resetShuffle(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const outcome = await inTransaction(async (client) => {
      const found = await client.query(
        'select name, status from batches where id = $1 for update',
        [batchId]
      )
      const batch = found.rows[0]
      if (!batch) return { code: 404, message: 'Batch not found.' }
      if (batch.status !== 'Shuffled') {
        return { code: 400, message: 'Only a shuffled batch can be reset. (Closed batches must be reopened first.)' }
      }
      if (String(req.body?.confirmName ?? '').trim() !== batch.name) {
        return { code: 400, message: 'Type the exact batch name to confirm.' }
      }

      const counts = await client.query(
        `select count(*)::int as slots,
                count(*) filter (where status = 'Picked')::int as picked
         from slots where batch_id = $1`,
        [batchId]
      )

      await client.query('delete from student_sessions where batch_id = $1', [batchId])
      await client.query('delete from slots where batch_id = $1', [batchId])
      await client.query(
        'update students set needs_reassignment = false, added_after_shuffle = false where batch_id = $1',
        [batchId]
      )
      await client.query(
        'update batch_supervisors set dropped_out = false, dropped_at = null where batch_id = $1',
        [batchId]
      )
      await client.query(
        "update batches set status = 'Setup', shuffled_at = null, link_enabled = false where id = $1",
        [batchId]
      )

      return { code: 200, slots: counts.rows[0].slots, picked: counts.rows[0].picked }
    })

    if (outcome.code !== 200) return res.status(outcome.code).json({ message: outcome.message })

    await logAction(
      'Shuffle reset',
      `${outcome.slots} numbers cleared, ${outcome.picked} pick(s) discarded. Student link switched off.`,
      req.admin.email,
      batchId
    )
    res.json({ message: 'The shuffle was reset. The batch is back in Setup.' })
  } catch (error) {
    console.error('Reset shuffle failed:', error.message)
    res.status(500).json({ message: 'Could not reset the shuffle.' })
  }
}