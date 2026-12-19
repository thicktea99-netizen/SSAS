import { query } from './db.js'

const readId = (value) => {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// GET /api/batches/:id/results
export async function getResults(req, res) {
  const batchId = readId(req.params.id)
  if (!batchId) return res.status(400).json({ message: 'Invalid batch.' })

  try {
    const batchResult = await query('select id, name, status from batches where id = $1', [batchId])
    const batch = batchResult.rows[0]
    if (!batch) return res.status(404).json({ message: 'Batch not found.' })

    // Every student, with their pick (if they have made one)
    const studentRows = await query(
      `select s.id, s.student_id, s.full_name, s.needs_reassignment,
              sl.number, sl.picked_at,
              sup.full_name as supervisor_name, bs.dropped_out
       from students s
       left join slots sl
         on sl.student_id = s.id and sl.batch_id = s.batch_id and sl.status = 'Picked'
       left join batch_supervisors bs on bs.id = sl.batch_supervisor_id
       left join supervisors sup on sup.id = bs.supervisor_id
       where s.batch_id = $1
       order by lower(s.full_name), s.student_id`,
      [batchId]
    )

    const students = studentRows.rows.map((row) => {
      let status = 'Not picked'
      if (row.number !== null) {
        status = row.needs_reassignment || row.dropped_out ? 'Needs reassignment' : 'Picked'
      }
      return {
        id: row.id,
        studentId: row.student_id,
        fullName: row.full_name,
        number: row.number,
        supervisor: row.supervisor_name,
        pickedAt: row.picked_at,
        status,
      }
    })

    // Per supervisor: students given against capacity
    const supervisorRows = await query(
      `select sup.full_name, sup.department, bs.capacity, bs.dropped_out,
              count(sl.id) filter (where sl.status = 'Picked')::int as assigned
       from batch_supervisors bs
       join supervisors sup on sup.id = bs.supervisor_id
       left join slots sl on sl.batch_supervisor_id = bs.id
       where bs.batch_id = $1
       group by bs.id, sup.full_name, sup.department, bs.capacity, bs.dropped_out
       order by lower(sup.full_name)`,
      [batchId]
    )

    const count = (status) => students.filter((s) => s.status === status).length

    res.json({
      batch: { id: batch.id, name: batch.name, status: batch.status },
      counts: {
        total: students.length,
        picked: count('Picked'),
        notPicked: count('Not picked'),
        needsReassignment: count('Needs reassignment'),
      },
      students,
      supervisors: supervisorRows.rows.map((row) => ({
        name: row.full_name,
        department: row.department,
        capacity: row.capacity,
        assigned: row.assigned,
        droppedOut: row.dropped_out,
      })), 
    })
  } catch (error) {
    console.error('Get results failed:', error.message)
    res.status(500).json({ message: 'Could not load the results.' })
  }
}