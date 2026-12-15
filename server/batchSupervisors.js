import crypto from 'node:crypto'
import { inTransaction, query } from './db.js'
import { logAction } from './activity.js'

const readId = (value) => {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// Fair random order, using the computer's secure randomness
function shuffle(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

const LOCKED_MESSAGE = 'Capacities can only change while the batch is in Setup, before the shuffle.'

// GET /api/batches/:id/supervisors
// Every active supervisor, plus whether they take part in this batch and their capacity.
export async function getBatchSupervisors(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const found = await query(
      `select b.id, b.name, b.status,
        (select count(*)::int from students s where s.batch_id = b.id) as student_count
       from batches b where b.id = $1`,
      [batchId]
    )
    const batch = found.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })

    // Archived supervisors only show if they already took part in this batch
    const rows = await query(
      `select s.id as supervisor_id, s.full_name, s.department, s.archived,
        (bs.id is not null) as takes_part,
        coalesce(bs.capacity, 0) as capacity
       from supervisors s
       left join batch_supervisors bs
         on bs.supervisor_id = s.id and bs.batch_id = $1
       where not s.archived or bs.id is not null
       order by lower(s.full_name)`,
      [batchId]
    )

    const totalCapacity = rows.rows
      .filter((row) => row.takes_part)
      .reduce((sum, row) => sum + row.capacity, 0)

    res.json({
      batch: {
        id: batch.id,
        name: batch.name,
        status: batch.status,
        studentCount: batch.student_count,
        editable: batch.status === 'Setup',
      },
      supervisors: rows.rows,
      totalCapacity,
    })
  } catch (error) {
    console.error('Get batch supervisors failed:', error.message)
    res.status(500).json({ message: 'Could not load the supervisors for this batch.' })
  }
}

// PUT /api/batches/:id/supervisors/:supervisorId   body: { takesPart, capacity }
export async function setBatchSupervisor(req, res) {
  const batchId = readId(req.params.id)
  const supervisorId = readId(req.params.supervisorId)
  if (!batchId || !supervisorId) return res.status(400).json({ message: 'Invalid request.' })

  const takesPart = req.body?.takesPart === true
  const capacity = Number(req.body?.capacity ?? 0)
  if (!Number.isInteger(capacity) || capacity < 0 || capacity > 1000) {
    return res.status(400).json({ message: 'Capacity must be a whole number from 0 to 1000.' })
  }

  try {
    const batchResult = await query('select name, status from batches where id = $1', [batchId])
    const batch = batchResult.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })
    if (batch.status !== 'Setup') return res.status(400).json({ message: LOCKED_MESSAGE })

    const supResult = await query('select full_name, archived from supervisors where id = $1', [supervisorId])
    const supervisor = supResult.rows[0]
    if (!supervisor) return res.status(404).json({ message: 'Supervisor not found.' })

    const existingResult = await query(
      'select id, capacity from batch_supervisors where batch_id = $1 and supervisor_id = $2',
      [batchId, supervisorId]
    )
    const existing = existingResult.rows[0]

    if (takesPart) {
      if (supervisor.archived && !existing) {
        return res.status(400).json({ message: 'Archived supervisors cannot join a batch. Restore them first.' })
      }

      await query(
        `insert into batch_supervisors (batch_id, supervisor_id, capacity)
         values ($1, $2, $3)
         on conflict (batch_id, supervisor_id) do update set capacity = excluded.capacity`,
        [batchId, supervisorId, capacity]
      )

      if (!existing) {
        await logAction('Supervisor joined batch', `${supervisor.full_name} (capacity ${capacity})`, req.admin.email, batchId)
      } else if (existing.capacity !== capacity) {
        await logAction('Capacity changed', `${supervisor.full_name}: ${existing.capacity} -> ${capacity}`, req.admin.email, batchId)
      }
    } else if (existing) {
      await query('delete from batch_supervisors where id = $1', [existing.id])
      await logAction('Supervisor left batch', supervisor.full_name, req.admin.email, batchId)
    }

    res.json({ ok: true })
  } catch (error) {
    console.error('Set batch supervisor failed:', error.message)
    res.status(500).json({ message: 'Could not save the change.' })
  }
}

// POST /api/batches/:id/split-evenly
// Splits the students evenly over the supervisors taking part.
// Any leftover places go to randomly chosen supervisors.
export async function splitEvenly(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const outcome = await inTransaction(async (client) => {
      const found = await client.query('select name, status from batches where id = $1 for update', [batchId])
      const batch = found.rows[0]
      if (!batch) return { code: 404, message: 'Batch not found.' }
      if (batch.status !== 'Setup') return { code: 400, message: LOCKED_MESSAGE }

      const students = await client.query('select count(*)::int as total from students where batch_id = $1', [batchId])
      const studentCount = students.rows[0].total
      if (studentCount === 0) return { code: 400, message: 'Add students to this batch before splitting.' }

      const taking = await client.query(
        `select bs.id, s.full_name
         from batch_supervisors bs
         join supervisors s on s.id = bs.supervisor_id
         where bs.batch_id = $1
         order by bs.id`,
        [batchId]
      )
      const list = taking.rows
      if (list.length === 0) return { code: 400, message: 'Tick at least one supervisor first.' }

      const base = Math.floor(studentCount / list.length)
      const extras = new Set(shuffle(list.map((row) => row.id)).slice(0, studentCount % list.length))

      const summary = []
      for (const row of list) {
        const capacity = base + (extras.has(row.id) ? 1 : 0)
        await client.query('update batch_supervisors set capacity = $1 where id = $2', [capacity, row.id])
        summary.push(`${row.full_name}: ${capacity}`)
      }

      return { code: 200, summary: summary.join(', ') }
    })

    if (outcome.code !== 200) return res.status(outcome.code).json({ message: outcome.message })
    await logAction('Capacities split evenly', outcome.summary, req.admin.email, batchId)
    res.json({ message: 'The students were split evenly.' })
  } catch (error) {
    console.error('Split evenly failed:', error.message)
    res.status(500).json({ message: 'Could not split the capacities.' })
  }
}