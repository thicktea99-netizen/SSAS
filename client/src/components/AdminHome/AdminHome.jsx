import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import styles from './AdminHome.module.css'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/AuthContext'

function AdminHome() {
  const { admin } = useAuth()
  const [batch, setBatch] = useState(undefined) // undefined = still loading, null = none active
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    api('/api/batches/active')
      .then(setBatch)
      .catch(() => setFailed(true))
  }, [])

  const statusClass =
    batch?.status === 'Shuffled' ? styles.badgeShuffled : styles.badgeSetup

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Welcome to SSAS</h1>
        <p className={styles.text}>
          You are signed in as <strong>{admin.email}</strong>.
        </p>
      </div>

      {!failed && batch !== undefined && (
        <div className={batch ? styles.banner : styles.bannerEmpty}>
          {batch ? (
            <>
              <div className={styles.bannerTop}>
                <span className={styles.bannerLabel}>Active batch</span>
                <span className={statusClass}>{batch.status}</span>
              </div>
              <h2 className={styles.bannerName}>{batch.name}</h2>
              <p className={styles.bannerCounts}>
                {batch.student_count} student{batch.student_count === 1 ? '' : 's'} ·{' '}
                {batch.supervisor_count} supervisor{batch.supervisor_count === 1 ? '' : 's'}
              </p>
              <Link className={styles.bannerLink} to="/admin/batches">
                Open batches
              </Link>
            </>
          ) : (
            <>
              <h2 className={styles.bannerName}>No active batch</h2>
              <p className={styles.bannerCounts}>
                Create a batch, or make an existing one active, to start a draw.
              </p>
              <Link className={styles.bannerLink} to="/admin/batches">
                Go to batches
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export default AdminHome