import crypto from 'node:crypto'
import { query } from './db.js'
import { normalizeStudentId, isValidStudentId } from './students.js'

const MAX_ID_TRIES = 3
const MAX_DEVICE_TRIES = 10
const LOCK_MINUTES = 15
const SESSION_DAYS = 30

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex')
const newSessionToken = () => crypto.randomBytes(32).toString('base64url')
const deviceKey = (req) => `ip:${req.ip ?? 'unknown'}`

const BAD_LINK = 'This link is not valid any more. Please ask for the current link.'

// The batch behind a link, or null if the link is wrong, old, switched off or not usable
async function batchForLink(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null
  const result = await query(
    `select id, name, status from batches
     where link_token = $1 and link_enabled and is_active and status = 'Shuffled'`,
    [token]
  )
  return result.rows[0] ?? null
}

// When these keys are locked until (or null if they are not locked)
async function lockedUntil(keys) {
  const result = await query(
    'select max(locked_until) as until from login_attempts where key = any($1) and locked_until > now()',
    [keys]
  )
  return result.rows[0]?.until ?? null
}

// Count one wrong attempt against a key; lock it when it reaches the limit
async function recordFailure(key, maxTries) {
  const counted = await query(
    `insert into login_attempts (key, failed_count, last_attempt_at)
     values ($1, 1, now())
     on conflict (key) do update set
       failed_count = case
         when login_attempts.last_attempt_at is null
           or login_attempts.last_attempt_at < now() - interval '${LOCK_MINUTES} minutes'
         then 1 else login_attempts.failed_count + 1 end,
       last_attempt_at = now()
     returning failed_count`,
    [key]
  )
  const count = counted.rows[0].failed_count

  if (count >= maxTries) {
    const locked = await query(
      `update login_attempts
       set failed_count = 0, locked_until = now() + interval '${LOCK_MINUTES} minutes'
       where key = $1 returning locked_until`,
      [key]
    )
    return { left: 0, lockedUntil: locked.rows[0].locked_until }
  }
  return { left: maxTries - count, lockedUntil: null }
}

// GET /api/pick/:token
export async function checkLink(req, res) {
  try {
    const batch = await batchForLink(req.params.token)
    res.json(batch ? { valid: true, batchName: batch.name } : { valid: false, batchName: '' })
  } catch (error) {
    console.error('Check link failed:', error.message)
    res.status(500).json({ message: 'Something went wrong. Please try again.' })
  }
}


// GET /api/pick/:token/me
// The student's own result if they have picked, otherwise only card COUNTS
// (the numbers stay hidden until a student has picked).
export async function getMyView(req, res) {
  const { batch, student } = req

  try {
    const mine = await query(
      `select sl.number, sl.picked_at, bs.dropped_out,
              sup.full_name, sup.department, sup.email, sup.phone
       from slots sl
       left join batch_supervisors bs on bs.id = sl.batch_supervisor_id
       left join supervisors sup on sup.id = bs.supervisor_id
       where sl.batch_id = $1 and sl.student_id = $2 and sl.status = 'Picked'`,
      [batch.id, student.id]
    )
    const row = mine.rows[0]

    let result = null
    let cards = null

    if (row) {
      const pending = student.needs_reassignment || row.dropped_out
      result = {
        number: row.number,
        pickedAt: row.picked_at,
        needsReassignment: Boolean(pending),
        supervisor:
          pending || !row.full_name
            ? null
            : { name: row.full_name, department: row.department, email: row.email, phone: row.phone },
      }
    } else {
      const counts = await query(
        `select count(*)::int as total,
                count(*) filter (where status = 'Picked')::int as taken
         from slots
         where batch_id = $1 and status <> 'Removed'`,
        [batch.id]
      )
      cards = { total: counts.rows[0].total, taken: counts.rows[0].taken }
    }

    res.json({
      student: { studentId: student.student_id, fullName: student.full_name },
      batchName: batch.name,
      result,
      cards,
    })
  } catch (error) {
    console.error('Student view failed:', error.message)
    res.status(500).json({ message: 'Something went wrong. Please try again.' })
  }
}



// POST /api/pick/:token/login   body: { studentId }
export async function studentLogin(req, res) {
  const studentId = normalizeStudentId(req.body?.studentId)
  if (!studentId || studentId.length > 60) {
    return res.status(400).json({ message: 'Please enter your Student ID.' })
  }

  const idKey = `id:${studentId}`
  const device = deviceKey(req)

  try {
    const until = await lockedUntil([idKey, device])
    if (until) {
      return res.status(429).json({
        message: 'Too many wrong attempts. Please wait a few minutes and try again.',
        lockedUntil: until,
      })
    }

    const batch = await batchForLink(req.params.token)
    if (!batch) return res.status(403).json({ message: BAD_LINK })

    const found = isValidStudentId(studentId)
      ? await query(
          'select id, student_id, full_name from students where batch_id = $1 and student_id = $2',
          [batch.id, studentId]
        )
      : { rows: [] }
    const student = found.rows[0]

    if (!student) {
      const [byId, byDevice] = await Promise.all([
        recordFailure(idKey, MAX_ID_TRIES),
        recordFailure(device, MAX_DEVICE_TRIES),
      ])
      const locked = byId.lockedUntil ?? byDevice.lockedUntil
      const triesLeft = Math.min(byId.left, byDevice.left)
      return res.status(locked ? 429 : 401).json({
        message: locked
          ? 'Too many wrong attempts. Please wait a few minutes and try again.'
          : 'We could not find that Student ID in this batch.',
        triesLeft,
        lockedUntil: locked,
      })
    }

    // Success: clear the failure counters and create a session
    await query(
      'update login_attempts set failed_count = 0, locked_until = null where key = any($1)',
      [[idKey, device]]
    )

    const session = newSessionToken()
    await query(
      `insert into student_sessions (token_hash, student_id, batch_id, link_token, expires_at)
       values ($1, $2, $3, $4, now() + interval '${SESSION_DAYS} days')`,
      [sha256(session), student.id, batch.id, req.params.token]
    )

    res.json({ session, student: { studentId: student.student_id, fullName: student.full_name } })
  } catch (error) {
    console.error('Student login failed:', error.message)
    res.status(500).json({ message: 'Something went wrong. Please try again.' })
  }
}

// GUARD: the link must be valid AND the student's session must be valid for that link
export async function requireStudent(req, res, next) {
  try {
    const batch = await batchForLink(req.params.token)
    if (!batch) return res.status(403).json({ message: BAD_LINK })

    const session = String(req.headers['x-student-session'] ?? '')
    if (session.length < 20 || session.length > 200) {
      return res.status(401).json({ message: 'Please log in again.' })
    }

    const result = await query(
      `select s.id, s.student_id, s.full_name, s.needs_reassignment
       from student_sessions ss
       join students s on s.id = ss.student_id
       where ss.token_hash = $1
         and ss.link_token = $2
         and ss.batch_id = $3
         and s.batch_id = $3
         and ss.expires_at > now()`,
      [sha256(session), req.params.token, batch.id]
    )
    const student = result.rows[0]
    if (!student) return res.status(401).json({ message: 'Please log in again.' })

    req.batch = batch
    req.student = student
    next()
  } catch (error) {
    console.error('Student check failed:', error.message)
    res.status(500).json({ message: 'Something went wrong. Please try again.' })
  }
}


// POST /api/pick/:token/logout
export async function studentLogout(req, res) {
  const session = String(req.headers['x-student-session'] ?? '')
  try {
    if (session.length >= 20 && session.length <= 200) {
      await query('delete from student_sessions where token_hash = $1', [sha256(session)])
    }
    res.json({ message: 'Signed out.' })
  } catch (error) {
    console.error('Student logout failed:', error.message)
    res.status(500).json({ message: 'Something went wrong. Please try again.' })
  }
}