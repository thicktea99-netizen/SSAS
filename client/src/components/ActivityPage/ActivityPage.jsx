import { useEffect, useState } from 'react'
import styles from './ActivityPage.module.css'
import { api } from '../../lib/api'

// Colour the action label by what kind of action it is
function toneOf(action) {
  const text = action.toLowerCase()
  if (text.includes('delet') || text.includes('removed') || text.includes('reset') || text.includes('closed')) {
    return styles.toneDanger
  }
  if (text.includes('picked') || text.includes('shuffle') || text.includes('active') || text.includes('created')) {
    return styles.toneGood
  }
  return styles.toneNeutral
}

const formatTime = (value) =>
  new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium' })

function ActivityPage() {
  const [entries, setEntries] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [batches, setBatches] = useState([])
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('') // the search text, after a short pause in typing
  const [batchId, setBatchId] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  // The batch dropdown
  useEffect(() => {
    api('/api/batches')
      .then(setBatches)
      .catch(() => {})
  }, [])

  // Wait a moment after typing stops, so we do not ask the server on every letter
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const buildPath = (before) => {
    const params = new URLSearchParams()
    if (term) params.set('search', term)
    if (batchId) params.set('batchId', batchId)
    if (before) params.set('before', before)
    const text = params.toString()
    return `/api/activity${text ? `?${text}` : ''}`
  }

  // Start again from the newest entry whenever the search, the batch or the refresh changes
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api(buildPath())
      .then((result) => {
        if (cancelled) return
        setEntries(result.entries)
        setHasMore(result.hasMore)
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [term, batchId, reload])

  const loadMore = async () => {
    setLoadingMore(true)
    try {
      const result = await api(buildPath(entries[entries.length - 1].id))
      setEntries((current) => [...current, ...result.entries])
      setHasMore(result.hasMore)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Activity</h1>
          <p className={styles.intro}>
            A record of everything that happens in SSAS. Entries cannot be changed or deleted.
          </p>
        </div>
        <button className={styles.secondaryButton} type="button" onClick={() => setReload((n) => n + 1)}>
          Refresh
        </button>
      </div>

      <div className={styles.toolbar}>
        <input
          className={styles.search}
          type="search"
          placeholder="Search actions, details, admins or batches"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select className={styles.select} value={batchId} onChange={(event) => setBatchId(event.target.value)}>
          <option value="">All batches</option>
          {batches.map((batch) => (
            <option key={batch.id} value={batch.id}>
              {batch.name}
            </option>
          ))}
        </select>
      </div>

      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.list}>
        {loading && <p className={styles.empty}>Loading...</p>}

        {!loading && entries.length === 0 && <p className={styles.empty}>No activity found.</p>}

        {!loading &&
          entries.map((entry) => (
            <div className={styles.row} key={entry.id}>
              <div className={styles.rowTop}>
                <span className={`${styles.action} ${toneOf(entry.action)}`}>{entry.action}</span>
                <span className={styles.time}>{formatTime(entry.at)}</span>
              </div>
              {entry.details && <p className={styles.details}>{entry.details}</p>}
              <p className={styles.meta}>
                <span>{entry.by ?? 'Student'}</span>
                {entry.batch && <span>Batch: {entry.batch}</span>}
              </p>
            </div>
          ))}
      </div>

      {!loading && hasMore && (
        <button className={styles.loadMore} type="button" disabled={loadingMore} onClick={loadMore}>
          {loadingMore ? 'Loading...' : 'Load more'}
        </button>
      )}
    </div>
  )
}

export default ActivityPage