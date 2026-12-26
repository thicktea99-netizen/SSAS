import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import styles from './AdminHome.module.css'
import { api } from '../../lib/api'
import { STEPS } from '../WelcomeTour/tourSteps'

function AdminHome() {
  const { openTour } = useOutletContext() // the tour lives in the layout
  const [batch, setBatch] = useState(undefined) // undefined = still loading, null = none active
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    api('/api/batches/active')
      .then(setBatch)
      .catch(() => setFailed(true))
  }, [])

  const statusClass = batch?.status === 'Shuffled' ? styles.badgeShuffled : styles.badgeSetup

  return (
    <div className={styles.page}>
      <section className={styles.welcome}>
        <h1 className={styles.title}>Welcome to the Student Supervisor Allocation System</h1>
        <p className={styles.lead}>
          A fair, transparent and fully automatic way to allocate final-year students to their supervisors.
        </p>
        <button className={styles.tourButton} type="button" onClick={openTour}>
          Take the tour
        </button>
      </section>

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

      <section className={styles.guide}>
        <h2 className={styles.guideTitle}>How it works</h2>
        <ol className={styles.steps}>
          {STEPS.map((step, index) => (
            <li className={styles.step} key={step.title}>
              <span className={styles.stepNumber}>{index + 1}</span>
              <div>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepText}>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

export default AdminHome