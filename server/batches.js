import { inTransaction, query } from './db.js'
import { logAction } from './activity.js'

const readName = (body) => String(body?.name ?? '').trim()
const nameProblem = (name) =>
  name.length < 2 || name.length > 100 ? 'The batch name must be between 2 and 100 characters.' : null

const readId = (req) => {
  const id = Number(req.params.id)
  return Number.isInteger(id) ? id : null
}


// GET /api/batches
export async function listBatches(req, res) {
  try {
    const result = await query(`
      select b.id, b.name, b.status, b.is_active, b.shuffled_at, b.created_at,
        (select count(*)::int from students s where s.batch_id = b.id) as student_count,
        (select count(*)::int from batch_supervisors bs where bs.batch_id = b.id) as supervisor_count
      from batches b
      order by b.created_at desc, b.id desc
    `)
    res.json(result.rows)
  } catch (error) {
    console.error('List batches failed:', error.message)
    res.status(500).json({ message: 'Could not load the batches.' })
  }
}

// POST /api/batches
// The new batch becomes active ONLY if no batch is active yet.
export async function createBatch(req, res) {
  const name = readName(req.body)
  const problem = nameProblem(name)
  if (problem) return res.status(400).json({ message: problem })

  const insertSql = `
    insert into batches (name, is_active)
    values ($1, not exists (select 1 from batches where is_active))
    returning id, name, status, is_active`

  try {
    let result
    try {
      result = await query(insertSql, [name])
    } catch (error) {
      // Two admins creating at the very same moment: retry as a non-active batch
      if (error.code === '23505' && error.constraint === 'batches_one_active') {
        result = await query(
          'insert into batches (name, is_active) values ($1, false) returning id, name, status, is_active',
          [name]
        )
      } else {
        throw error
      }
    }
    const batch = result.rows[0]
    await logAction(
      'Batch created',
      batch.is_active ? `${batch.name} (made active)` : batch.name,
      req.admin.email,
      batch.id
    )
    res.status(201).json(batch)
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'A batch with this name already exists.' })
    }
    console.error('Create batch failed:', error.message)
    res.status(500).json({ message: 'Could not create the batch.' })
  }
}

// PUT /api/batches/:id   body: { name }
export async function renameBatch(req, res) {
  const id = readId(req)
  if (!id) return res.status(400).json({ message: 'Invalid batch.' })

  const name = readName(req.body)
  const problem = nameProblem(name)
  if (problem) return res.status(400).json({ message: problem })

  try {
    const found = await query('select name, status from batches where id = $1', [id])
    const batch = found.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })
    if (batch.status === 'Closed') {
      return res.status(400).json({ message: 'A closed batch cannot be renamed.' })
    }

    await query('update batches set name = $1 where id = $2', [name, id])
    await logAction('Batch renamed', `${batch.name} -> ${name}`, req.admin.email, id)
    res.json({ id, name })
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'A batch with this name already exists.' })
    }
    console.error('Rename batch failed:', error.message)
    res.status(500).json({ message: 'Could not rename the batch.' })
  }
}

// POST /api/batches/:id/activate
// Switches the old active batch off and this one on, in one safe step.
export async function activateBatch(req, res) {
  const id = readId(req)
  if (!id) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const outcome = await inTransaction(async (client) => {
      const found = await client.query('select name, status, is_active from batches where id = $1 for update', [id])
      const batch = found.rows[0]
      if (!batch) return { code: 404, message: 'Batch not found.' }
      if (batch.status === 'Closed') return { code: 400, message: 'A closed batch cannot be made active.' }
      if (batch.is_active) return { code: 200, already: true, name: batch.name }

      // The old active batch also loses its student link
      await client.query('update batches set is_active = false, link_enabled = false where is_active')
      await client.query('update batches set is_active = true where id = $1', [id])
      return { code: 200, name: batch.name }
    })

    if (outcome.code !== 200) return res.status(outcome.code).json({ message: outcome.message })
    if (!outcome.already) await logAction('Batch made active', outcome.name, req.admin.email, id)
    res.json({ message: 'The batch is now active.' })
  } catch (error) {
    console.error('Activate batch failed:', error.message)
    res.status(500).json({ message: 'Could not make the batch active.' })
  }
}

// POST /api/batches/:id/close
export async function closeBatch(req, res) {
  const id = readId(req)
  if (!id) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const found = await query('select name, status from batches where id = $1', [id])
    const batch = found.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })
    if (batch.status === 'Closed') return res.status(400).json({ message: 'This batch is already closed.' })

    await query(
      "update batches set status = 'Closed', is_active = false, link_enabled = false where id = $1",
      [id]
    )
    await logAction('Batch closed', batch.name, req.admin.email, id)
    res.json({ message: 'The batch was closed.' })
  } catch (error) {
    console.error('Close batch failed:', error.message)
    res.status(500).json({ message: 'Could not close the batch.' })
  }
}

// POST /api/batches/:id/reopen   (root only)
// Goes back to Shuffled if it had been shuffled, otherwise to Setup.
export async function reopenBatch(req, res) {
  const id = readId(req)
  if (!id) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const found = await query('select name, status, shuffled_at from batches where id = $1', [id])
    const batch = found.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })
    if (batch.status !== 'Closed') return res.status(400).json({ message: 'This batch is not closed.' })

    const status = batch.shuffled_at ? 'Shuffled' : 'Setup'
    await query('update batches set status = $1 where id = $2', [status, id])
    await logAction('Batch reopened', `${batch.name} (back to ${status})`, req.admin.email, id)
    res.json({ message: 'The batch was reopened.' })
  } catch (error) {
    console.error('Reopen batch failed:', error.message)
    res.status(500).json({ message: 'Could not reopen the batch.' })
  }
}

// DELETE /api/batches/:id   body: { confirmName }
// Removes the batch AND its students, slots, sessions and supervisor entries.
export async function deleteBatch(req, res) {
  const id = readId(req)
  if (!id) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const found = await query('select name from batches where id = $1', [id])
    const batch = found.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })

    if (String(req.body?.confirmName ?? '').trim() !== batch.name) {
      return res.status(400).json({ message: 'Type the exact batch name to confirm.' })
    }

    await query('delete from batches where id = $1', [id])
    await logAction('Batch deleted', batch.name, req.admin.email)
    res.json({ message: 'The batch was deleted.' })
  } catch (error) {
    console.error('Delete batch failed:', error.message)
    res.status(500).json({ message: 'Could not delete the batch.' })
  }
}

// GET /api/batches/active
// Returns the one active batch, or null when there isn't one.
export async function getActiveBatch(req, res) {
  try {
    const result = await query(`
      select b.id, b.name, b.status,
        (select count(*)::int from students s where s.batch_id = b.id) as student_count,
        (select count(*)::int from batch_supervisors bs where bs.batch_id = b.id) as supervisor_count
      from batches b
      where b.is_active
      limit 1
    `)
    res.json(result.rows[0] ?? null)
  } catch (error) {
    console.error('Get active batch failed:', error.message)
    res.status(500).json({ message: 'Could not load the active batch.' })
  }
}