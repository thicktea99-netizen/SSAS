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
      `select s.id, s.student_id, s.full_name,
              sl.number, sl.picked_at,
              sup.full_name as supervisor_name
       from students s
       left join slots sl
         on sl.student_id = s.id and sl.batch_id = s.batch_id and sl.status = 'Picked'
       left join batch_supervisors bs on bs.id = sl.batch_supervisor_id
       left join supervisors sup on sup.id = bs.supervisor_id
       where s.batch_id = $1
       order by lower(s.full_name), s.student_id`,
      [batchId]
    )

    const students = studentRows.rows.map((row) => ({
      id: row.id,
      studentId: row.student_id,
      fullName: row.full_name,
      number: row.number,
      supervisor: row.supervisor_name,
      pickedAt: row.picked_at,
      status: row.number !== null ? 'Picked' : 'Not picked',
    }))

    // Per supervisor: students given against capacity
    const supervisorRows = await query(
      `select sup.full_name, sup.department, bs.capacity,
              count(sl.id) filter (where sl.status = 'Picked')::int as assigned
       from batch_supervisors bs
       join supervisors sup on sup.id = bs.supervisor_id
       left join slots sl on sl.batch_supervisor_id = bs.id
       where bs.batch_id = $1
       group by bs.id, sup.full_name, sup.department, bs.capacity
       order by lower(sup.full_name)`,
      [batchId]
    )

    const picked = students.filter((s) => s.status === 'Picked').length

    res.json({
      batch: { id: batch.id, name: batch.name, status: batch.status },
      counts: {
        total: students.length,
        picked,
        notPicked: students.length - picked,
      },
      students,
      supervisors: supervisorRows.rows.map((row) => ({
        name: row.full_name,
        department: row.department,
        capacity: row.capacity,
        assigned: row.assigned,
      })),
    })
  } catch (error) {
    console.error('Get results failed:', error.message)
    res.status(500).json({ message: 'Could not load the results.' })
  }
}