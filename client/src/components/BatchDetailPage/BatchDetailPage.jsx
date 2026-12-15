import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import styles from './BatchDetailPage.module.css'
import { api } from '../../lib/api'

function BatchDetailPage() {
  const { id } = useParams()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [drafts, setDrafts] = useState({}) // capacity values being typed, by supervisor id
  const [splitting, setSplitting] = useState(false)

  const load = async () => {
    try {
      setData(await api(`/api/batches/${id}/supervisors`))
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [id])

    // Show the change on screen at once, then save it in the background.
  // If the server refuses it, the row goes back to how it was.
  const save = async (supervisorId, takesPart, capacity) => {
    setError('')
    setSuccess('')

    const before = data.supervisors.find((row) => row.supervisor_id === supervisorId)
    const apply = (changes) =>
      setData((current) => ({
        ...current,
        supervisors: current.supervisors.map((row) =>
          row.supervisor_id === supervisorId ? { ...row, ...changes } : row
        ),
      }))

    apply({ takes_part: takesPart, capacity: takesPart ? capacity : 0 })

    try {
      await api(`/api/batches/${id}/supervisors/${supervisorId}`, {
        method: 'PUT',
        body: JSON.stringify({ takesPart, capacity }),
      })
    } catch (err) {
      apply({ takes_part: before.takes_part, capacity: before.capacity })
      setError(err.message)
    }
  }

  const clearDraft = (supervisorId) =>
    setDrafts((current) => {
      const next = { ...current }
      delete next[supervisorId]
      return next
    })

  // Saves a typed capacity when the box loses focus
  const commitCapacity = async (row) => {
    const draft = drafts[row.supervisor_id]
    if (draft === undefined) return
    clearDraft(row.supervisor_id)

    const value = Number(draft)
    if (draft.trim() === '' || !Number.isInteger(value) || value < 0 || value > 1000) {
      setError('Capacity must be a whole number from 0 to 1000.')
      return
    }
    if (value === row.capacity) return
    await save(row.supervisor_id, true, value)
  }

  const handleSplit = async () => {
    setError('')
    setSuccess('')
    setSplitting(true)
    try {
      await api(`/api/batches/${id}/split-evenly`, { method: 'POST' })
      setSuccess('The students were split evenly across the chosen supervisors.')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSplitting(false)
    }
  }

  if (loading) return <p className={styles.empty}>Loading...</p>

  if (!data) {
    return (
      <div className={styles.page}>
        <Link className={styles.back} to="/admin/batches">← Back to batches</Link>
        {error && <p className={styles.error}>{error}</p>}
      </div>
    )
  }

  const { batch, supervisors } = data
  const totalCapacity = supervisors
    .filter((row) => row.takes_part)
    .reduce((sum, row) => sum + row.capacity, 0)
  const short = totalCapacity < batch.studentCount

  return (
    <div className={styles.page}>
      <Link className={styles.back} to="/admin/batches">← Back to batches</Link>

      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{batch.name}</h1>
          <p className={styles.intro}>
            Choose the supervisors taking part and how many students each one gets.
          </p>
        </div>
        <button
          className={styles.primaryButton}
          type="button"
          disabled={!batch.editable || splitting || batch.studentCount === 0}
          onClick={handleSplit}
        >
          {splitting ? 'Splitting...' : 'Split evenly'}
        </button>
      </div>

      <div className={short ? styles.summaryShort : styles.summary}>
        <span>
          Total capacity <strong>{totalCapacity}</strong>
        </span>
        <span>
          Students <strong>{batch.studentCount}</strong>
        </span>
        {short && batch.studentCount > 0 && (
          <span className={styles.warning}>
            Capacity is below the number of students. The shuffle will not run until it is raised.
          </span>
        )}
      </div>

      {!batch.editable && (
        <p className={styles.locked}>
          This batch is {batch.status}, so capacities are locked.
        </p>
      )}

      {error && <p className={styles.error}>{error}</p>}
      {success && <p className={styles.success}>{success}</p>}

      <div className={styles.list}>
        {supervisors.length === 0 && (
          <p className={styles.empty}>No supervisors yet. Add them on the Supervisors page first.</p>
        )}

        {supervisors.map((row) => (
          <div className={styles.row} key={row.supervisor_id}>
            <label className={styles.who}>
              <input
                className={styles.checkbox}
                type="checkbox"
                checked={row.takes_part}
                disabled={!batch.editable}
                onChange={() => save(row.supervisor_id, !row.takes_part, row.capacity)}
              />
              <span>
                <span className={styles.name}>
                  {row.full_name}
                  {row.archived && <span className={styles.archived}>Archived</span>}
                </span>
                <span className={styles.detail}>{row.department || 'No department'}</span>
              </span>
            </label>

            <label className={styles.capacity}>
              Capacity
              <input
                className={styles.number}
                type="number"
                min="0"
                max="1000"
                value={drafts[row.supervisor_id] ?? row.capacity}
                disabled={!batch.editable || !row.takes_part}
                onChange={(event) => setDrafts({ ...drafts, [row.supervisor_id]: event.target.value })}
                onBlur={() => commitCapacity(row)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.target.blur()
                }}
              />
            </label>
          </div>
        ))}
      </div>
    </div>
  )
}

export default BatchDetailPage