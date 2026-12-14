import styles from './AccessDenied.module.css'
import { useBranding } from '../../lib/BrandingContext'

function CrossIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

function WarningIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
      <path d="M12 6v8M12 18h.01" />
    </svg>
  )
}

function AccessDenied({ email, serverError, onSignOut }) {
  const { logo } = useBranding()

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <img className={styles.logo} src={logo} alt="SSAS logo" />

        <div className={serverError ? styles.badgeWarning : styles.badgeDanger}>
          {serverError ? <WarningIcon /> : <CrossIcon />}
        </div>

        <h1 className={styles.title}>
          {serverError ? 'Cannot reach the server' : 'You do not have access'}
        </h1>

        <p className={styles.text}>
          {serverError
            ? 'Please check your internet connection and try again in a moment.'
            : 'This Google account is not on the SSAS admin list. Ask the root admin to add you, or sign in with a different account.'}
        </p>

        {email && !serverError && (
          <p className={styles.email}>Signed in as {email}</p>
        )}

        <button type="button" className={styles.button} onClick={onSignOut}>
          Sign out
        </button>
      </div>
    </main>
  )
}

export default AccessDenied