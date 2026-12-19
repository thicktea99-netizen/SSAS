import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import styles from './ResultsPage.module.css'
import { api } from '../../lib/api'

const FILTERS = ['All', 'Picked', 'Not picked', 'Needs reassignment']

function ResultsPage() {
  const { id } = useParams()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')

  const load = async () => {
    try {
      setData(await api(`/api/batches/${id}/results`))
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Load now, then again every 20 seconds so a live draw can be watched
  useEffect(() => {
    load()
    const timer = setInterval(load, 20000)
    return () => clearInterval(timer)
  }, [id])

  if (loading) return <p className={styles.empty}>Loading...</p>

  if (!data) {
    return (
      <div className={styles.page}>
        <Link className={styles.back} to="/admin/batches">← Back to batches</Link>
        {error && <p className={styles.error}>{error}</p>}
      </div>
    )
  }

  const { batch, counts, students, supervisors } = data
  const term = search.trim().toLowerCase()

  const visible = students.filter((s) => {
    if (filter !== 'All' && s.status !== filter) return false
    if (!term) return true
    return [s.fullName, s.studentId, s.supervisor].some((value) => (value ?? '').toLowerCase().includes(term))
  })

  const statusClass = (status) =>
    status === 'Picked' ? styles.statusPicked : status === 'Needs reassignment' ? styles.statusReassign : styles.statusWaiting

  const formatTime = (value) =>
    value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''

  return (
    <div className={styles.page}>
      <Link className={styles.back} to="/admin/batches">← Back to batches</Link>

      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{batch.name}</h1>
          <p className={styles.intro}>Results</p>
        </div>
        <button className={styles.secondaryButton} type="button" onClick={load}>
          Refresh
        </button>
      </div>

      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.stats}>
        <div className={styles.stat}>
          <span className={styles.statNumber}>{counts.total}</span>
          <span className={styles.statLabel}>Students</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statNumber}>{counts.picked}</span>
          <span className={styles.statLabel}>Picked</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statNumber}>{counts.notPicked}</span>
          <span className={styles.statLabel}>Not picked yet</span>
        </div>
        {counts.needsReassignment > 0 && (
          <div className={styles.stat}>
            <span className={styles.statNumberWarn}>{counts.needsReassignment}</span>
            <span className={styles.statLabel}>Need reassignment</span>
          </div>
        )}
      </div>

      {batch.status === 'Setup' && (
        <p className={styles.note}>
          This batch has not been shuffled yet, so no one has picked. Results will appear here once students start picking.
        </p>
      )}

      {supervisors.length > 0 && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Supervisors</h2>
          <div className={styles.supervisorList}>
            {supervisors.map((sup) => {
              const percent = sup.capacity > 0 ? Math.min(100, Math.round((sup.assigned / sup.capacity) * 100)) : 0
              return (
                <div className={styles.supervisorRow} key={`${sup.name}-${sup.department}`}>
                  <div className={styles.supervisorTop}>
                    <span className={styles.supervisorName}>
                      {sup.name}
                      {sup.droppedOut && <span className={styles.dropped}>Dropped out</span>}
                    </span>
                    <span className={styles.supervisorCount}>
                      {sup.assigned} / {sup.capacity}
                    </span>
                  </div>
                  <div className={styles.bar}>
                    <div className={styles.barFill} style={{ width: `${percent}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <div className={styles.toolbar}>
        <input
          className={styles.search}
          type="search"
          placeholder="Search by name, Student ID or supervisor"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className={styles.filters}>
          {FILTERS.map((name) => (
            <button
              key={name}
              type="button"
              className={filter === name ? styles.filterActive : styles.filterButton}
              onClick={() => setFilter(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Student</th>
              <th>Number</th>
              <th>Supervisor</th>
              <th>Picked at</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td className={styles.emptyCell} colSpan={5}>
                  {students.length === 0 ? 'This batch has no students yet.' : 'No students match.'}
                </td>
              </tr>
            )}
            {visible.map((s) => (
              <tr key={s.id}>
                <td>
                  <span className={styles.studentName}>{s.fullName}</span>
                  <span className={styles.studentId}>{s.studentId}</span>
                </td>
                <td>{s.number ?? '—'}</td>
                <td>{s.supervisor ?? '—'}</td>
                <td>{formatTime(s.pickedAt) || '—'}</td>
                <td>
                  <span className={statusClass(s.status)}>{s.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default ResultsPage