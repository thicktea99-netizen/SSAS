import styles from './AdminHome.module.css'
import { useAuth } from '../../lib/AuthContext'

function AdminHome() {
  const { admin } = useAuth()

  return (
    <div className={styles.card}>
      <h1 className={styles.title}>Welcome to SSAS</h1>
      <p className={styles.text}>
        You are signed in as <strong>{admin.email}</strong>.
      </p>
      <p className={styles.text}>
        Batches, supervisors, students and the shuffle will appear in the menu as we build them.
      </p>
    </div>
  )
}

export default AdminHome