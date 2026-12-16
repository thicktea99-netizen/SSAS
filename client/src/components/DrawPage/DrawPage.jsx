import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import styles from './DrawPage.module.css'
import { api } from '../../lib/api'

function DrawPage() {
  const { id } = useParams()

  const [draw, setDraw] = useState(null)
  const [link, setLink] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [copied, setCopied] = useState(false)

  // One dialog at a time: null, 'shuffle', 'regenerate' or 'reset'
  const [dialog, setDialog] = useState(null)
  const [confirmName, setConfirmName] = useState('')
  const [dialogError, setDialogError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const details = await api(`/api/batches/${id}/draw`)
      setDraw(details)
      setLink(details.batch.status === 'Shuffled' ? await api(`/api/batches/${id}/link`) : null)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [id])

  const openDialog = (type) => {
    setConfirmName('')
    setDialogError('')
    setDialog(type)
  }

  const closeDialog = () => {
    if (!busy) setDialog(null)
  }

  // Runs one request, then refreshes the page
  const run = async (path, options, message) => {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await api(path, options)
      setSuccess(message)
      await load()
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const submitDialog = async (event) => {
    event.preventDefault()
    setDialogError('')
    setBusy(true)
    try {
      if (dialog === 'shuffle') {
        await api(`/api/batches/${id}/shuffle`, { method: 'POST' })
        setSuccess('The shuffle is done and the batch is locked.')
      } else if (dialog === 'regenerate') {
        await api(`/api/batches/${id}/link/regenerate`, { method: 'POST' })
        setSuccess('A new link was created. The old link no longer works.')
      } else if (dialog === 'reset') {
        await api(`/api/batches/${id}/reset-shuffle`, {
          method: 'POST',
          body: JSON.stringify({ confirmName }),
        })
        setSuccess('The shuffle was reset. The batch is back in Setup.')
      }
      setDialog(null)
      await load()
    } catch (err) {
      setDialogError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const toggleLink = () =>
    run(
      `/api/batches/${id}/link/${link.enabled ? 'disable' : 'enable'}`,
      { method: 'POST' },
      link.enabled ? 'The student link is off.' : 'The student link is on.'
    )

  const linkUrl = link?.token ? `${window.location.origin}/pick/${link.token}` : null

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(linkUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Could not copy automatically. Select the link and copy it by hand.')
    }
  }

  if (loading) return <p className={styles.empty}>Loading...</p>

  if (!draw) {
    return (
      <div className={styles.page}>
        <Link className={styles.back} to="/admin/batches">← Back to batches</Link>
        {error && <p className={styles.error}>{error}</p>}
      </div>
    )
  }

  const { batch } = draw
  const statusClass =
    batch.status === 'Shuffled' ? styles.badgeShuffled : batch.status === 'Closed' ? styles.badgeClosed : styles.badgeSetup

  const checks = [
    { ok: draw.students > 0, text: `${draw.students} student${draw.students === 1 ? '' : 's'} in the batch` },
    { ok: draw.supervisors > 0, text: `${draw.supervisors} supervisor${draw.supervisors === 1 ? '' : 's'} with a capacity` },
    {
      ok: draw.students > 0 && draw.totalCapacity >= draw.students,
      text: `Total capacity ${draw.totalCapacity} against ${draw.students} student${draw.students === 1 ? '' : 's'}`,
    },
    { ok: batch.isActive, text: batch.isActive ? 'This is the active batch' : 'This is not the active batch' },
  ]

  return (
    <div className={styles.page}>
      <Link className={styles.back} to="/admin/batches">← Back to batches</Link>

      <div className={styles.header}>
        <h1 className={styles.title}>{batch.name}</h1>
        <div className={styles.badges}>
          {batch.isActive && <span className={styles.badgeActive}>Active</span>}
          <span className={statusClass}>{batch.status}</span>
        </div>
      </div>

      {error && <p className={styles.error}>{error}</p>}
      {success && <p className={styles.success}>{success}</p>}

      {batch.status === 'Setup' && (
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Ready to shuffle?</h2>
          <ul className={styles.checks}>
            {checks.map((check) => (
              <li key={check.text} className={check.ok ? styles.checkOk : styles.checkBad}>
                <span className={styles.mark}>{check.ok ? '✓' : '✕'}</span>
                {check.text}
              </li>
            ))}
          </ul>

          {draw.problems.length > 0 && (
            <div className={styles.problems}>
              {draw.problems.map((problem) => (
                <p key={problem}>{problem}</p>
              ))}
            </div>
          )}

          <p className={styles.note}>
            The shuffle can be done only once. It creates the numbered cards and locks the student list and the
            capacities. The supervisor behind each number is decided at the moment a student picks it.
          </p>

          <button
            className={styles.primaryButton}
            type="button"
            disabled={!draw.canShuffle || busy}
            onClick={() => openDialog('shuffle')}
          >
            Run the shuffle
          </button>
        </section>
      )}

      {batch.status === 'Shuffled' && (
        <>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Shuffle done</h2>
            <div className={styles.stats}>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{draw.slots}</span>
                <span className={styles.statLabel}>Numbers</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{draw.picked}</span>
                <span className={styles.statLabel}>Picked</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{draw.slots - draw.picked}</span>
                <span className={styles.statLabel}>Left</span>
              </div>
            </div>
          </section>

          <section className={styles.card}>
            <div className={styles.linkHeader}>
              <h2 className={styles.cardTitle}>Student link</h2>
              {link && <span className={link.enabled ? styles.on : styles.off}>{link.enabled ? 'On' : 'Off'}</span>}
            </div>

            {link && !link.canUse && <p className={styles.problems}>{link.problem}</p>}

            {link && link.canUse && (
              <>
                {linkUrl ? (
                  <div className={link.enabled ? styles.linkBox : styles.linkBoxOff}>
                    <input className={styles.linkInput} type="text" value={linkUrl} readOnly onFocus={(e) => e.target.select()} />
                    <button className={styles.secondaryButton} type="button" onClick={copyLink}>
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                ) : (
                  <p className={styles.note}>No link has been created yet. Switch it on to create one.</p>
                )}

                {linkUrl && !link.enabled && (
                  <p className={styles.note}>The link is off, so students cannot use it until you switch it on.</p>
                )}

                <div className={styles.actions}>
                  <button className={styles.primaryButton} type="button" disabled={busy} onClick={toggleLink}>
                    {link.enabled ? 'Switch off' : 'Switch on'}
                  </button>
                  {linkUrl && (
                    <button className={styles.secondaryButton} type="button" disabled={busy} onClick={() => openDialog('regenerate')}>
                      Create a new link
                    </button>
                  )}
                </div>
              </>
            )}
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Reset the shuffle</h2>
            <p className={styles.note}>
              Clears all numbers and picks, switches the student link off, and returns the batch to Setup so you can
              change capacities and shuffle again.
            </p>
            <button className={styles.dangerButton} type="button" disabled={busy} onClick={() => openDialog('reset')}>
              Reset shuffle
            </button>
          </section>
        </>
      )}

      {batch.status === 'Closed' && (
        <section className={styles.card}>
          <p className={styles.note}>This batch is closed, so the draw is read-only. The root admin can reopen it.</p>
        </section>
      )}

      {dialog && (
        <div className={styles.overlay} onClick={closeDialog}>
          <form className={styles.dialog} onClick={(event) => event.stopPropagation()} onSubmit={submitDialog}>
            {dialog === 'shuffle' && (
              <>
                <h2 className={styles.dialogTitle}>Run the shuffle?</h2>
                <p className={styles.dialogText}>
                  This creates {draw.students} numbered cards and locks the student list and the capacities for{' '}
                  <strong>{batch.name}</strong>. It can only be done once, unless you reset it.
                </p>
              </>
            )}

            {dialog === 'regenerate' && (
              <>
                <h2 className={styles.dialogTitle}>Create a new link?</h2>
                <p className={styles.dialogText}>
                  The old link stops working at once, and every student who is logged in will have to start again.
                  You will need to send the new link to the students.
                </p>
              </>
            )}

            {dialog === 'reset' && (
              <>
                <h2 className={styles.dialogTitle}>Reset the shuffle?</h2>
                <p className={styles.dialogText}>
                  This deletes all numbers and discards {draw.picked} pick{draw.picked === 1 ? '' : 's'} already
                  made. It cannot be undone. Type the batch name to confirm.
                </p>
                <input
                  className={styles.input}
                  type="text"
                  value={confirmName}
                  onChange={(event) => setConfirmName(event.target.value)}
                  placeholder={batch.name}
                  autoFocus
                />
              </>
            )}

            {dialogError && <p className={styles.error}>{dialogError}</p>}

            <div className={styles.dialogButtons}>
              <button className={styles.secondaryButton} type="button" onClick={closeDialog} disabled={busy}>
                Cancel
              </button>
              <button
                className={dialog === 'reset' ? styles.dangerSolid : styles.primaryButton}
                type="submit"
                disabled={busy || (dialog === 'reset' && confirmName.trim() !== batch.name)}
              >
                {busy ? 'Working...' : dialog === 'shuffle' ? 'Run the shuffle' : dialog === 'regenerate' ? 'Create new link' : 'Reset shuffle'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default DrawPage