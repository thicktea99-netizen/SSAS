import crypto from 'node:crypto'
import { inTransaction, query } from './db.js'
import { logAction } from './activity.js'

const readId = (value) => {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

const newToken = () => crypto.randomBytes(32).toString('base64url')

// Why the link can't be used right now (null means it can)
function linkProblem(batch) {
  if (batch.status === 'Closed') return 'This batch is closed.'
  if (batch.status !== 'Shuffled') return 'Run the shuffle first. The student link only works after the shuffle.'
  if (!batch.is_active) return 'This batch is not the active batch. Make it active first.'
  return null
}

// GET /api/batches/:id/link
export async function getLink(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const found = await query(
      'select status, is_active, link_token, link_enabled from batches where id = $1',
      [batchId]
    )
    const batch = found.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })

    const problem = linkProblem(batch)
    res.json({
      enabled: batch.link_enabled,
      token: batch.link_token,
      canUse: problem === null,
      problem,
    })
  } catch (error) {
    console.error('Get link failed:', error.message)
    res.status(500).json({ message: 'Could not load the student link.' })
  }
}

// POST /api/batches/:id/link/enable
export async function enableLink(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const outcome = await inTransaction(async (client) => {
      const found = await client.query(
        'select name, status, is_active, link_token from batches where id = $1 for update',
        [batchId]
      )
      const batch = found.rows[0]
      if (!batch) return { code: 404, message: 'Batch not found.' }
      const problem = linkProblem(batch)
      if (problem) return { code: 400, message: problem }

      await client.query(
        'update batches set link_enabled = true, link_token = coalesce(link_token, $2) where id = $1',
        [batchId, newToken()]
      )
      return { code: 200, name: batch.name }
    })

    if (outcome.code !== 200) return res.status(outcome.code).json({ message: outcome.message })
    await logAction('Student link switched on', outcome.name, req.admin.email, batchId)
    res.json({ message: 'The student link is on.' })
  } catch (error) {
    console.error('Enable link failed:', error.message)
    res.status(500).json({ message: 'Could not switch the link on.' })
  }
}

// POST /api/batches/:id/link/disable
export async function disableLink(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const result = await query(
      'update batches set link_enabled = false where id = $1 returning name',
      [batchId]
    )
    if (!result.rows[0]) return res.status(404).json({ message: 'Batch not found.' })

    await logAction('Student link switched off', result.rows[0].name, req.admin.email, batchId)
    res.json({ message: 'The student link is off.' })
  } catch (error) {
    console.error('Disable link failed:', error.message)
    res.status(500).json({ message: 'Could not switch the link off.' })
  }
}

// POST /api/batches/:id/link/regenerate
// A new token: the old link stops working and every student session ends.
export async function regenerateLink(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const outcome = await inTransaction(async (client) => {
      const found = await client.query(
        'select name, status, is_active from batches where id = $1 for update',
        [batchId]
      )
      const batch = found.rows[0]
      if (!batch) return { code: 404, message: 'Batch not found.' }
      const problem = linkProblem(batch)
      if (problem) return { code: 400, message: problem }

      await client.query('update batches set link_token = $2 where id = $1', [batchId, newToken()])
      const ended = await client.query('delete from student_sessions where batch_id = $1', [batchId])
      return { code: 200, name: batch.name, ended: ended.rowCount }
    })

    if (outcome.code !== 200) return res.status(outcome.code).json({ message: outcome.message })
    await logAction(
      'Student link regenerated',
      `${outcome.name}: old link cancelled, ${outcome.ended} student session(s) ended`,
      req.admin.email,
      batchId
    )
    res.json({ message: 'A new link was created. The old link no longer works.' })
  } catch (error) {
    console.error('Regenerate link failed:', error.message)
    res.status(500).json({ message: 'Could not create a new link.' })
  }
}