import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import styles from './BatchesPage.module.css'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/AuthContext'

function BatchesPage() {
  const { isRoot } = useAuth()

  const [batches, setBatches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [menuId, setMenuId] = useState(null) // which card's "More" menu is open

  // One dialog at a time: null, or { type: 'create' | 'rename' | 'close' | 'delete', batch }
  const [dialog, setDialog] = useState(null)
  const [name, setName] = useState('')
  const [confirmName, setConfirmName] = useState('')
  const [dialogError, setDialogError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = async () => {
    try {
      setBatches(await api('/api/batches'))
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  // Close the More menu with the Esc key
  useEffect(() => {
    if (menuId === null) return
    const onKey = (event) => {
      if (event.key === 'Escape') setMenuId(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuId])

  const openDialog = (type, batch = null) => {
    setMenuId(null)
    setName(type === 'rename' ? batch.name : '')
    setConfirmName('')
    setDialogError('')
    setDialog({ type, batch })
  }

  const closeDialog = () => {
    if (!saving) setDialog(null)
  }

  // Runs one request from a dialog, then refreshes the list
  const submitDialog = async (event) => {
    event.preventDefault()
    setDialogError('')
    setSuccess('')
    setSaving(true)
    const { type, batch } = dialog
    try {
      if (type === 'create') {
        await api('/api/batches', { method: 'POST', body: JSON.stringify({ name }) })
        setSuccess('The batch was created.')
      } else if (type === 'rename') {
        await api(`/api/batches/${batch.id}`, { method: 'PUT', body: JSON.stringify({ name }) })
        setSuccess('The batch was renamed.')
      } else if (type === 'close') {
        await api(`/api/batches/${batch.id}/close`, { method: 'POST' })
        setSuccess(`${batch.name} was closed.`)
      } else if (type === 'delete') {
        await api(`/api/batches/${batch.id}`, { method: 'DELETE', body: JSON.stringify({ confirmName }) })
        setSuccess(`${batch.name} was deleted.`)
      }
      setDialog(null)
      await load()
    } catch (err) {
      setDialogError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // Quick actions that need no dialog
  const quickAction = async (batch, action, message) => {
    setMenuId(null)
    setBusyId(batch.id)
    setError('')
    setSuccess('')
    try {
      await api(`/api/batches/${batch.id}/${action}`, { method: 'POST' })
      setSuccess(message)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const statusClass = (status) =>
    status === 'Shuffled' ? styles.badgeShuffled : status === 'Closed' ? styles.badgeClosed : styles.badgeSetup

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Batches</h1>
          <p className={styles.intro}>
            A batch is one cohort of students. Only one batch can be active at a time, and the
            student link always belongs to the active batch.
          </p>
        </div>
        <button className={styles.primaryButton} type="button" onClick={() => openDialog('create')}>
          New batch
        </button>
      </div>

      {error && <p className={styles.error}>{error}</p>}
      {success && <p className={styles.success}>{success}</p>}

      {loading && <p className={styles.empty}>Loading...</p>}

      {!loading && batches.length === 0 && (
        <p className={styles.empty}>No batches yet. Click "New batch" to create the first one.</p>
      )}

      {menuId !== null && <div className={styles.backdrop} onClick={() => setMenuId(null)} />}

      <div className={styles.list}>
        {batches.map((b) => (
          <div className={styles.card} key={b.id}>
            <div className={styles.top}>
              <h2 className={styles.name}>{b.name}</h2>
              <div className={styles.badges}>
                {b.is_active && <span className={styles.badgeActive}>Active</span>}
                <span className={statusClass(b.status)}>{b.status}</span>
              </div>
            </div>

            <p className={styles.counts}>
              {b.student_count} student{b.student_count === 1 ? '' : 's'} · {b.supervisor_count} supervisor
              {b.supervisor_count === 1 ? '' : 's'}
            </p>

            <div className={styles.mainActions}>
              <Link className={styles.linkButton} to={`/admin/batches/${b.id}`}>
                Supervisors
              </Link>
              <Link className={styles.linkButton} to={`/admin/batches/${b.id}/students`}>
                Students
              </Link>
              <Link className={styles.linkButton} to={`/admin/batches/${b.id}/draw`}>
                Draw
              </Link>
              <Link className={styles.linkButton} to={`/admin/batches/${b.id}/results`}>
                Results
              </Link>
            </div>

            <div className={styles.footerActions}>
              <div>
                {!b.is_active && b.status !== 'Closed' && (
                  <button
                    className={styles.activateButton}
                    type="button"
                    disabled={busyId === b.id}
                    onClick={() => quickAction(b, 'activate', `${b.name} is now the active batch.`)}
                  >
                    Make active
                  </button>
                )}
              </div>

              <div className={styles.moreWrap}>
                <button
                  className={styles.moreButton}
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuId === b.id}
                  onClick={() => setMenuId(menuId === b.id ? null : b.id)}
                >
                  ⋯ More
                </button>

                {menuId === b.id && (
                  <div className={styles.menu} role="menu">
                    {b.status !== 'Closed' && (
                      <button className={styles.menuItem} type="button" role="menuitem" onClick={() => openDialog('rename', b)}>
                        Rename
                      </button>
                    )}
                    {b.status !== 'Closed' && (
                      <button className={styles.menuItem} type="button" role="menuitem" onClick={() => openDialog('close', b)}>
                        Close batch
                      </button>
                    )}
                    {b.status === 'Closed' && isRoot && (
                      <button
                        className={styles.menuItem}
                        type="button"
                        role="menuitem"
                        disabled={busyId === b.id}
                        onClick={() => quickAction(b, 'reopen', `${b.name} was reopened.`)}
                      >
                        Reopen batch
                      </button>
                    )}
                    <button className={styles.menuDanger} type="button" role="menuitem" onClick={() => openDialog('delete', b)}>
                      Delete batch
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {dialog && (
        <div className={styles.overlay} onClick={closeDialog}>
          <form className={styles.dialog} onClick={(event) => event.stopPropagation()} onSubmit={submitDialog}>
            {(dialog.type === 'create' || dialog.type === 'rename') && (
              <>
                <h2 className={styles.dialogTitle}>{dialog.type === 'create' ? 'New batch' : 'Rename batch'}</h2>
                <label className={styles.label}>
                  Batch name
                  <input
                    className={styles.input}
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={100}
                    placeholder="For example: 2026 Final Year"
                    required
                    autoFocus
                  />
                </label>
              </>
            )}

            {dialog.type === 'close' && (
              <>
                <h2 className={styles.dialogTitle}>Close this batch?</h2>
                <p className={styles.dialogText}>
                  <strong>{dialog.batch.name}</strong> becomes read-only history, stops being the active batch, and
                  its student link is switched off. Only the root admin can reopen it.
                </p>
              </>
            )}

            {dialog.type === 'delete' && (
              <>
                <h2 className={styles.dialogTitle}>Delete this batch?</h2>
                <p className={styles.dialogText}>
                  This permanently deletes <strong>{dialog.batch.name}</strong> together with its students,
                  numbers and picks. It cannot be undone. Type the batch name to confirm.
                </p>
                <input
                  className={styles.input}
                  type="text"
                  value={confirmName}
                  onChange={(event) => setConfirmName(event.target.value)}
                  placeholder={dialog.batch.name}
                  autoFocus
                />
              </>
            )}

            {dialogError && <p className={styles.error}>{dialogError}</p>}

            <div className={styles.dialogButtons}>
              <button className={styles.secondaryButton} type="button" onClick={closeDialog}>
                Cancel
              </button>
              <button
                className={dialog.type === 'delete' ? styles.dangerSolid : styles.primaryButton}
                type="submit"
                disabled={saving || (dialog.type === 'delete' && confirmName.trim() !== dialog.batch.name)}
              >
                {saving
                  ? 'Working...'
                  : dialog.type === 'create'
                    ? 'Create'
                    : dialog.type === 'rename'
                      ? 'Save'
                      : dialog.type === 'close'
                        ? 'Close batch'
                        : 'Delete batch'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default BatchesPage