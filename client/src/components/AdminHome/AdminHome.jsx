import styles from './AdminHome.module.css'

function AdminHome({ admin, onSignOut }) {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>SSAS Admin</h1>
        <p className={styles.text}>
          Signed in as <strong>{admin.email}</strong>
        </p>
        <span className={styles.role}>{admin.role}</span>
        <button type="button" className={styles.button} onClick={onSignOut}>
          Sign out
        </button>
      </div>
    </main>
  )
}

export default AdminHome