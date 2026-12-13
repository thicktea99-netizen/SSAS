import { useEffect, useState } from 'react'
import styles from './AdminsPage.module.css'
import { api } from '../../lib/api'

function AdminsPage() {
  const [admins, setAdmins] = useState([])
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [toRemove, setToRemove] = useState(null) // the admin waiting for confirmation

  const loadAdmins = async () => {
    try {
      setAdmins(await api('/api/admins'))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAdmins()
  }, [])

  const handleAdd = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setBusy(true)
    try {
      await api('/api/admins', { method: 'POST', body: JSON.stringify({ email }) })
      setSuccess(`${email.trim().toLowerCase()} was added.`)
      setEmail('')
      await loadAdmins()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleRemove = async () => {
    const target = toRemove
    setToRemove(null)
    setError('')
    setSuccess('')
    setBusy(true)
    try {
      await api(`/api/admins/${target.id}`, { method: 'DELETE' })
      setSuccess(`${target.email} was removed.`)
      await loadAdmins()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Admins</h1>
      <p className={styles.intro}>
        People on this list can sign in to SSAS with their Google account.
      </p>

      <div className={styles.note}>
        While the Google app is in Testing mode, each new admin must also be added to{' '}
        <strong>Test users</strong> in Google Cloud, or Google will block them before they reach SSAS.
      </div>

      <form className={styles.form} onSubmit={handleAdd}>
        <input
          className={styles.input}
          type="email"
          placeholder="Google email address"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <button className={styles.addButton} type="submit" disabled={busy}>
          Add admin
        </button>
      </form>

      {error && <p className={styles.error}>{error}</p>}
      {success && <p className={styles.success}>{success}</p>}

      <div className={styles.list}>
        {loading && <p className={styles.empty}>Loading...</p>}

        {!loading &&
          admins.map((admin) => (
            <div className={styles.row} key={admin.id}>
              <div className={styles.who}>
                <span className={styles.email}>{admin.email}</span>
                <span className={styles.date}>
                  Added {new Date(admin.created_at).toLocaleDateString()}
                </span>
              </div>
              <span className={admin.role === 'root' ? styles.badgeRoot : styles.badge}>
                {admin.role}
              </span>
              {admin.role !== 'root' ? (
                <button
                  className={styles.removeButton}
                  type="button"
                  disabled={busy}
                  onClick={() => setToRemove(admin)}
                >
                  Remove
                </button>
              ) : (
                <span />
              )}
            </div>
          ))}
      </div>

      {toRemove && (
        <div className={styles.overlay} onClick={() => setToRemove(null)}>
          <div className={styles.dialog} onClick={(event) => event.stopPropagation()}>
            <h2 className={styles.dialogTitle}>Remove this admin?</h2>
            <p className={styles.dialogText}>
              <strong>{toRemove.email}</strong> will lose access immediately.
            </p>
            <div className={styles.dialogButtons}>
              <button className={styles.cancelButton} type="button" onClick={() => setToRemove(null)}>
                Cancel
              </button>
              <button className={styles.confirmButton} type="button" onClick={handleRemove}>
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminsPage