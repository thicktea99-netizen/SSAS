import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import styles from './StudentsPage.module.css'
import { api } from '../../lib/api'

const emptyForm = { studentId: '', fullName: '' }

function StudentsPage() {
  const { id } = useParams()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // One dialog at a time: null, or { type: 'form' | 'remove', student }
  const [dialog, setDialog] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [dialogError, setDialogError] = useState('')
  const [saving, setSaving] = useState(false)

  
  // Import dialog
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [importError, setImportError] = useState('')
  const [importBusy, setImportBusy] = useState(false)


  const load = async () => {
    try {
      setData(await api(`/api/batches/${id}/students`))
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

  const openAdd = () => {
    setForm(emptyForm)
    setDialogError('')
    setDialog({ type: 'form', student: null })
  }

  const openEdit = (student) => {
    setForm({ studentId: student.student_id, fullName: student.full_name })
    setDialogError('')
    setDialog({ type: 'form', student })
  }

  const openRemove = (student) => {
    setDialogError('')
    setDialog({ type: 'remove', student })
  }

  const closeDialog = () => {
    if (!saving) setDialog(null)
  }

  // IDs are shown in capitals with no spaces as you type
  const handleId = (event) =>
    setForm({ ...form, studentId: event.target.value.toUpperCase().replace(/\s+/g, '') })

  const handleName = (event) => setForm({ ...form, fullName: event.target.value })

  const submitForm = async (event) => {
    event.preventDefault()
    setDialogError('')
    setSuccess('')
    setSaving(true)
    const { student } = dialog
    try {
      if (student) {
        await api(`/api/students/${student.id}`, { method: 'PUT', body: JSON.stringify(form) })
        setSuccess('The student was saved.')
      } else {
        await api(`/api/batches/${id}/students`, { method: 'POST', body: JSON.stringify(form) })
        setSuccess('The student was added.')
      }
      setDialog(null)
      await load()
    } catch (err) {
      setDialogError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const confirmRemove = async () => {
    const { student } = dialog
    setDialogError('')
    setSuccess('')
    setSaving(true)
    try {
      await api(`/api/students/${student.id}`, { method: 'DELETE' })
      setSuccess(`${student.full_name} was removed.`)
      setDialog(null)
      await load()
    } catch (err) {
      setDialogError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const openImport = () => {
    setImportFile(null)
    setPreview(null)
    setImportError('')
    setImportOpen(true)
  }

  const closeImport = () => {
    if (!importBusy) setImportOpen(false)
  }

  // Step 1 of the import: check the file and show what would happen (nothing is saved)
  const handleFileChosen = async (event) => {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return

    setImportError('')
    setPreview(null)
    setImportFile(null)

    if (file.size > 2 * 1024 * 1024) {
      setImportError('The file must be 2 MB or smaller.')
      return
    }

    const form = new FormData()
    form.append('file', file)

    setImportBusy(true)
    try {
      const result = await api(`/api/batches/${id}/students/import`, { method: 'POST', body: form })
      setImportFile(file)
      setPreview(result)
    } catch (err) {
      setImportError(err.message)
    } finally {
      setImportBusy(false)
    }
  }

  // Step 2: send the same file again to really save it
  const runImport = async () => {
    const form = new FormData()
    form.append('file', importFile)

    setImportError('')
    setImportBusy(true)
    try {
      const result = await api(`/api/batches/${id}/students/import/confirm`, { method: 'POST', body: form })
      setSuccess(
        `Import finished: ${result.added} added, ${result.duplicates} duplicates skipped, ${result.problems} problem rows skipped.`
      )
      setImportOpen(false)
      await load()
    } catch (err) {
      setImportError(err.message)
    } finally {
      setImportBusy(false)
    }
  }

  // A small CSV with just the two headings, made right here in the browser
  const downloadTemplate = () => {
    const csv = 'Student ID,Student Name\r\n'
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'students_template.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  if (loading) return <p className={styles.empty}>Loading...</p>

  if (!data) {
    return (
      <div className={styles.page}>
        <Link className={styles.back} to="/admin/batches">← Back to batches</Link>
        {error && <p className={styles.error}>{error}</p>}
      </div>
    )
  }

  const { batch, students } = data
  const term = search.trim().toLowerCase()
  const visible = students.filter(
    (s) => s.student_id.toLowerCase().includes(term) || s.full_name.toLowerCase().includes(term)
  )

  return (
    <div className={styles.page}>
      <Link className={styles.back} to="/admin/batches">← Back to batches</Link>

      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{batch.name}</h1>
          <p className={styles.intro}>
            {students.length} student{students.length === 1 ? '' : 's'} in this batch.
          </p>
        </div>


        <div className={styles.headerButtons}>
          <button className={styles.secondaryButton} type="button" disabled={!batch.editable} onClick={openImport}>
            Import
          </button>
          <button className={styles.primaryButton} type="button" disabled={!batch.editable} onClick={openAdd}>
            Add student
          </button>
        </div>

        


      </div>

      {!batch.editable && (
        <p className={styles.locked}>
          This batch is {batch.status}, so the student list is locked.
        </p>
      )}

      <input
        className={styles.search}
        type="search"
        placeholder="Search by name or Student ID"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      {error && <p className={styles.error}>{error}</p>}
      {success && <p className={styles.success}>{success}</p>}

      <div className={styles.list}>
        {visible.length === 0 && (
          <p className={styles.empty}>
            {students.length === 0
              ? 'No students yet. Click "Add student" to add the first one.'
              : 'No students match your search.'}
          </p>
        )}

        {visible.map((s) => (
          <div className={styles.row} key={s.id}>
            <div className={styles.who}>
              <span className={styles.name}>{s.full_name}</span>
              <span className={styles.detail}>{s.student_id}</span>
            </div>
            {batch.editable && (
              <div className={styles.actions}>
                <button className={styles.secondaryButton} type="button" onClick={() => openEdit(s)}>
                  Edit
                </button>
                <button className={styles.dangerButton} type="button" onClick={() => openRemove(s)}>
                  Remove
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {dialog && dialog.type === 'form' && (
        <div className={styles.overlay} onClick={closeDialog}>
          <form className={styles.dialog} onClick={(event) => event.stopPropagation()} onSubmit={submitForm}>
            <h2 className={styles.dialogTitle}>{dialog.student ? 'Edit student' : 'Add student'}</h2>

            <label className={styles.label}>
              Student ID *
              <input
                className={styles.input}
                type="text"
                value={form.studentId}
                onChange={handleId}
                maxLength={30}
                placeholder="SOHAOHS220001"
                required
                autoFocus
              />
            </label>

            <label className={styles.label}>
              Full name *
              <input
                className={styles.input}
                type="text"
                value={form.fullName}
                onChange={handleName}
                maxLength={150}
                required
              />
            </label>

            {dialogError && <p className={styles.error}>{dialogError}</p>}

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

      {dialog && dialog.type === 'remove' && (
        <div className={styles.overlay} onClick={closeDialog}>
          <div className={styles.dialog} onClick={(event) => event.stopPropagation()}>
            <h2 className={styles.dialogTitle}>Remove this student?</h2>
            <p className={styles.dialogText}>
              <strong>{dialog.student.full_name}</strong> ({dialog.student.student_id}) will be removed from
              this batch.
            </p>

            {dialogError && <p className={styles.error}>{dialogError}</p>}

            <div className={styles.dialogButtons}>
              <button className={styles.secondaryButton} type="button" onClick={closeDialog}>
                Cancel
              </button>
              <button className={styles.dangerSolid} type="button" disabled={saving} onClick={confirmRemove}>
                {saving ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
          {importOpen && (
        <div className={styles.overlay} onClick={closeImport}>
          <div className={`${styles.dialog} ${styles.dialogWide}`} onClick={(event) => event.stopPropagation()}>
            <h2 className={styles.dialogTitle}>Import students</h2>
            <p className={styles.dialogText}>
              Choose an Excel (.xlsx) or CSV file. The first row must have the headings{' '}
              <strong>Student ID</strong> and <strong>Student Name</strong>.
            </p>

            <div className={styles.importTools}>
              <label className={styles.fileButton}>
                {importBusy && !preview ? 'Checking...' : importFile ? 'Choose a different file' : 'Choose file'}
                <input
                  className={styles.hiddenInput}
                  type="file"
                  accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  disabled={importBusy}
                  onChange={handleFileChosen}
                />
              </label>
              <button className={styles.linkText} type="button" onClick={downloadTemplate}>
                Download template
              </button>
            </div>

            {importFile && <p className={styles.fileName}>{importFile.name}</p>}

            {preview && (
              <>
                <div className={styles.counts}>
                  <span className={styles.countGood}>{preview.toAdd.length} to add</span>
                  <span className={styles.countWarn}>{preview.duplicates.length} duplicates</span>
                  <span className={styles.countBad}>{preview.problems.length} problems</span>
                </div>

                {preview.problems.length > 0 && (
                  <div className={styles.issueBlock}>
                    <h3 className={styles.issueTitle}>Rows with problems (will be skipped)</h3>
                    <ul className={styles.issueList}>
                      {preview.problems.slice(0, 50).map((p) => (
                        <li key={`p${p.row}`}>
                          Row {p.row}: {p.studentId || '(no ID)'} / {p.fullName || '(no name)'} — {p.reason}
                        </li>
                      ))}
                    </ul>
                    {preview.problems.length > 50 && (
                      <p className={styles.more}>...and {preview.problems.length - 50} more.</p>
                    )}
                  </div>
                )}

                {preview.duplicates.length > 0 && (
                  <div className={styles.issueBlock}>
                    <h3 className={styles.issueTitle}>Duplicates (will be skipped)</h3>
                    <ul className={styles.issueList}>
                      {preview.duplicates.slice(0, 50).map((d) => (
                        <li key={`d${d.row}`}>
                          Row {d.row}: {d.studentId} ({d.fullName}) — {d.reason}
                        </li>
                      ))}
                    </ul>
                    {preview.duplicates.length > 50 && (
                      <p className={styles.more}>...and {preview.duplicates.length - 50} more.</p>
                    )}
                  </div>
                )}

                {preview.toAdd.length === 0 && (
                  <p className={styles.dialogText}>There is nothing new to add from this file.</p>
                )}
              </>
            )}

            {importError && <p className={styles.error}>{importError}</p>}

            <div className={styles.dialogButtons}>
              <button className={styles.secondaryButton} type="button" onClick={closeImport} disabled={importBusy}>
                Cancel
              </button>
              <button
                className={styles.primaryButton}
                type="button"
                disabled={importBusy || !preview || preview.toAdd.length === 0}
                onClick={runImport}
              >
                {importBusy && preview ? 'Importing...' : `Import ${preview ? preview.toAdd.length : ''} students`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default StudentsPage

