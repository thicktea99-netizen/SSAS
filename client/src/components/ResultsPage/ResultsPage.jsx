import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import styles from './ResultsPage.module.css'
import { api, downloadFile } from '../../lib/api'

const FILTERS = ['All', 'Picked', 'Not picked']
const AUTO_REFRESH_MS = 20000
const MIN_SPIN_MS = 700

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function RefreshIcon() {
  return (
    <svg className={styles.refreshIcon} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.6-6.4" />
      <path d="M21 4v5h-5" />
    </svg>
  )
}

function ResultsPage() {
  const { id } = useParams()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [flash, setFlash] = useState(0) // changes whenever a number changes, to replay the flash
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [exporting, setExporting] = useState(false)

  const lastPicked = useRef(null)

  // Load the results. "spin" is true when the admin pressed the button.
  const load = async (spin = false) => {
    if (spin) setRefreshing(true)
    try {
      const [result] = await Promise.all([api(`/api/batches/${id}/results`), spin ? wait(MIN_SPIN_MS) : null])
      if (lastPicked.current !== null && lastPicked.current !== result.counts.picked) {
        setFlash((value) => value + 1)
      }
      lastPicked.current = result.counts.picked
      setData(result)
      setUpdatedAt(new Date())
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  // Load now, then again every 20 seconds so a live draw can be watched
  useEffect(() => {
    load()
    const timer = setInterval(() => load(), AUTO_REFRESH_MS)
    return () => clearInterval(timer)
  }, [id])

  const handleExport = async () => {
    setError('')
    setExporting(true)
    try {
      await downloadFile(`/api/batches/${id}/export`, 'results.xlsx')
    } catch (err) {
      setError(err.message)
    } finally {
      setExporting(false)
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

  const { batch, counts, students, supervisors } = data
  const term = search.trim().toLowerCase()

  const visible = students.filter((s) => {
    if (filter !== 'All' && s.status !== filter) return false
    if (!term) return true
    return [s.fullName, s.studentId, s.supervisor].some((value) => (value ?? '').toLowerCase().includes(term))
  })

  const statusClass = (status) => (status === 'Picked' ? styles.statusPicked : styles.statusWaiting)

  const formatTime = (value) =>
    value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''

  const updatedText = updatedAt
    ? updatedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : ''

  return (
    <div className={styles.page}>
      <Link className={styles.back} to="/admin/batches">← Back to batches</Link>

      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{batch.name}</h1>
          <p className={styles.intro}>Results</p>
        </div>
        <div className={styles.headerButtons}>
          <button
            className={refreshing ? `${styles.secondaryButton} ${styles.spinning}` : styles.secondaryButton}
            type="button"
            disabled={refreshing}
            onClick={() => load(true)}
          >
            <RefreshIcon />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button className={styles.primaryButton} type="button" disabled={exporting} onClick={handleExport}>
            {exporting ? 'Preparing...' : 'Download Excel'}
          </button>
        </div>
      </div>

      <p className={styles.live}>
        <span className={styles.liveDot} aria-hidden="true" />
        Live · updated at {updatedText}
      </p>

      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.stats} key={flash}>
        <div className={flash > 0 ? `${styles.stat} ${styles.statFlash}` : styles.stat}>
          <span className={styles.statNumber}>{counts.total}</span>
          <span className={styles.statLabel}>Students</span>
        </div>
        <div className={flash > 0 ? `${styles.stat} ${styles.statFlash}` : styles.stat}>
          <span className={styles.statNumber}>{counts.picked}</span>
          <span className={styles.statLabel}>Picked</span>
        </div>
        <div className={flash > 0 ? `${styles.stat} ${styles.statFlash}` : styles.stat}>
          <span className={styles.statNumber}>{counts.notPicked}</span>
          <span className={styles.statLabel}>Not picked yet</span>
        </div>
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
                    <span className={styles.supervisorName}>{sup.name}</span>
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