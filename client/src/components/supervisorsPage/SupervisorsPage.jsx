import { useEffect, useState } from 'react'
import styles from './SupervisorsPage.module.css'
import { api } from '../../lib/api'

const emptyForm = { fullName: '', department: '', email: '', phone: '' }

function SupervisorsPage() {
  const [supervisors, setSupervisors] = useState([])
  const [loading, setLoading] = useState(true)
  const [showArchived, setShowArchived] = useState(false)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busyId, setBusyId] = useState(null)

  // The add/edit dialog: null when closed, otherwise { id } (id is null when adding)
  const [dialog, setDialog] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      setSupervisors(await api(`/api/supervisors?archived=${showArchived}`))
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Reload whenever the Active / Archived switch changes
  useEffect(() => {
    load()
  }, [showArchived])

  const term = search.trim().toLowerCase()
  const visible = supervisors.filter((s) =>
    [s.full_name, s.department, s.email].some((value) => (value ?? '').toLowerCase().includes(term))
  )

  const openAdd = () => {
    setForm(emptyForm)
    setFormError('')
    setDialog({ id: null })
  }

  const openEdit = (supervisor) => {
    setForm({
      fullName: supervisor.full_name,
      department: supervisor.department ?? '',
      email: supervisor.email ?? '',
      phone: supervisor.phone ?? '',
    })
    setFormError('')
    setDialog({ id: supervisor.id })
  }

  const closeDialog = () => {
    if (!saving) setDialog(null)
  }

  const handleField = (field) => (event) => setForm({ ...form, [field]: event.target.value })

  const handleSave = async (event) => {
    event.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      if (dialog.id) {
        await api(`/api/supervisors/${dialog.id}`, { method: 'PUT', body: JSON.stringify(form) })
        setSuccess('The supervisor was saved.')
      } else {
        await api('/api/supervisors', { method: 'POST', body: JSON.stringify(form) })
        setSuccess('The supervisor was added.')
      }
      setDialog(null)
      await load()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleArchive = async (supervisor, archive) => {
    setBusyId(supervisor.id)
    setSuccess('')
    try {
      await api(`/api/supervisors/${supervisor.id}/${archive ? 'archive' : 'restore'}`, { method: 'POST' })
      setSuccess(`${supervisor.full_name} was ${archive ? 'archived' : 'restored'}.`)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Supervisors</h1>
          <p className={styles.intro}>
            The permanent list of supervisors. Archiving hides someone from new batches but keeps
            their history.
          </p>
        </div>
        <button className={styles.primaryButton} type="button" onClick={openAdd}>
          Add supervisor
        </button>
      </div>

      <div className={styles.toolbar}>
        <input
          className={styles.search}
          type="search"
          placeholder="Search by name, department or email"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className={styles.switch}>
          <button
            type="button"
            className={!showArchived ? styles.switchActive : styles.switchButton}
            onClick={() => setShowArchived(false)}
          >
            Active
          </button>
          <button
            type="button"
            className={showArchived ? styles.switchActive : styles.switchButton}
            onClick={() => setShowArchived(true)}
          >
            Archived
          </button>
        </div>
      </div>

      {error && <p className={styles.error}>{error}</p>}
      {success && <p className={styles.success}>{success}</p>}

      <div className={styles.list}>
        {loading && <p className={styles.empty}>Loading...</p>}

        {!loading && visible.length === 0 && (
          <p className={styles.empty}>
            {supervisors.length === 0
              ? showArchived
                ? 'No archived supervisors.'
                : 'No supervisors yet. Click "Add supervisor" to create the first one.'
              : 'No supervisors match your search.'}
          </p>
        )}

        {!loading &&
          visible.map((s) => (
            <div className={styles.row} key={s.id}>
              <div className={styles.who}>
                <span className={styles.name}>{s.full_name}</span>
                <span className={styles.detail}>{s.department || 'No department'}</span>
                <span className={styles.detail}>
                  {[s.email, s.phone].filter(Boolean).join(' · ') || 'No contact details'}
                </span>
              </div>
              <div className={styles.actions}>
                <button className={styles.secondaryButton} type="button" onClick={() => openEdit(s)}>
                  Edit
                </button>
                <button
                  className={styles.secondaryButton}
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() => handleArchive(s, !showArchived)}
                >
                  {showArchived ? 'Restore' : 'Archive'}
                </button>
              </div>
            </div>
          ))}
      </div>

      {dialog && (
        <div className={styles.overlay} onClick={closeDialog}>
          <form
            className={styles.dialog}
            onClick={(event) => event.stopPropagation()}
            onSubmit={handleSave}
          >
            <h2 className={styles.dialogTitle}>
              {dialog.id ? 'Edit supervisor' : 'Add supervisor'}
            </h2>

            <label className={styles.label}>
              Full name *
              <input
                className={styles.input}
                type="text"
                value={form.fullName}
                onChange={handleField('fullName')}
                maxLength={150}
                required
                autoFocus
              />
            </label>

            <label className={styles.label}>
              Department
              <input
                className={styles.input}
                type="text"
                value={form.department}
                onChange={handleField('department')}
                maxLength={150}
              />
            </label>

            <label className={styles.label}>
              Email
              <input
                className={styles.input}
                type="email"
                value={form.email}
                onChange={handleField('email')}
                maxLength={200}
              />
            </label>

            <label className={styles.label}>
              Phone
              <input
                className={styles.input}
                type="tel"
                value={form.phone}
                onChange={handleField('phone')}
                maxLength={40}
              />
            </label>

            {formError && <p className={styles.error}>{formError}</p>}

            <div className={styles.dialogButtons}>
              <button className={styles.secondaryButton} type="button" onClick={closeDialog}>
                Cancel
              </button>
              <button className={styles.primaryButton} type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default SupervisorsPage