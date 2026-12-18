import styles from './ResultCard.module.css'

const CONFETTI_PIECES = 40

function CheckIcon() {
  return (
    <svg className={styles.badgeIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

function MailIcon() {
  return (
    <svg className={styles.contactIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  )
}

function PhoneIcon() {
  return (
    <svg className={styles.contactIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
    </svg>
  )
}

// Initials for the avatar, skipping titles such as "Dr." or "Prof."
function initialsOf(name) {
  const words = String(name ?? '')
    .split(/\s+/)
    .filter((word) => word && !word.endsWith('.'))
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0][0].toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

function ResultCard({ view, batchName, schoolName, logo, celebrate, onSignOut }) {
  const { student, result } = view
  const supervisor = result.supervisor
  const pending = !supervisor

  const pickedAt = result.pickedAt
    ? new Date(result.pickedAt).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })
    : ''

  return (
    <main className={styles.page}>
      {celebrate && !pending && (
        <div className={`${styles.confetti} ${styles.noPrint}`} aria-hidden="true">
          {Array.from({ length: CONFETTI_PIECES }, (_, index) => (
            <span key={index} className={styles.piece} />
          ))}
        </div>
      )}

      <div className={styles.card}>
        <div className={styles.brand}>
          <img className={styles.logo} src={logo} alt="" />
          <span className={styles.school}>{schoolName}</span>
        </div>

        {pending ? (
          <>
            <h1 className={styles.title}>Your allocation is being updated</h1>
            <p className={styles.subtitle}>
              Your supervisor is being confirmed. Please check back later.
            </p>
            <div className={styles.numberWrap}>
              <span className={styles.numberLabel}>Your number</span>
              <span className={styles.number}>{result.number}</span>
            </div>
          </>
        ) : (
          <>
            <div className={celebrate ? `${styles.badge} ${styles.bounce}` : styles.badge}>
              <CheckIcon />
            </div>
            <h1 className={styles.title}>Congratulations!</h1>
            <p className={styles.subtitle}>Your project supervisor has been allocated.</p>

            <div className={styles.numberWrap}>
              <span className={styles.numberLabel}>Your number</span>
              <span className={styles.number}>{result.number}</span>
            </div>

            <section className={styles.supervisor}>
              <div className={styles.avatar}>{initialsOf(supervisor.name)}</div>
              <div className={styles.supervisorInfo}>
                <span className={styles.supervisorLabel}>Your supervisor</span>
                <span className={styles.supervisorName}>{supervisor.name}</span>
                {supervisor.department && <span className={styles.department}>{supervisor.department}</span>}
                {supervisor.email && (
                  <a className={styles.contact} href={`mailto:${supervisor.email}`}>
                    <MailIcon />
                    <span>{supervisor.email}</span>
                  </a>
                )}
                {supervisor.phone && (
                  <a className={styles.contact} href={`tel:${supervisor.phone.replace(/[^\d+]/g, '')}`}>
                    <PhoneIcon />
                    <span>{supervisor.phone}</span>
                  </a>
                )}
              </div>
            </section>
          </>
        )}

        <dl className={styles.details}>
          <div>
            <dt>Student</dt>
            <dd>{student.fullName}</dd>
          </div>
          <div>
            <dt>Student ID</dt>
            <dd>{student.studentId}</dd>
          </div>
          <div>
            <dt>Batch</dt>
            <dd>{batchName}</dd>
          </div>
          {pickedAt && (
            <div>
              <dt>Picked on</dt>
              <dd>{pickedAt}</dd>
            </div>
          )}
        </dl>

        {!pending && <p className={styles.final}>This allocation is final and cannot be changed.</p>}

        <p className={styles.footer}>The department wishes you all the best.</p>
      </div>

      <div className={`${styles.actions} ${styles.noPrint}`}>
        <button className={styles.printButton} type="button" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
        <button className={styles.signOut} type="button" onClick={onSignOut}>
          Sign out
        </button>
      </div>
    </main>
  )
}

export default ResultCard