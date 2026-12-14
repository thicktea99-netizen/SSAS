import { useEffect, useRef, useState } from 'react'
import styles from './SettingsPage.module.css'
import { api } from '../../lib/api'
import { useBranding } from '../../lib/BrandingContext'

function SettingsPage() {
  const { schoolName, logo, refresh } = useBranding()
  const fileInput = useRef(null)

  const [name, setName] = useState(schoolName)
  const [savingName, setSavingName] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Keep the field in step with the saved name once it has loaded
  useEffect(() => {
    setName(schoolName)
  }, [schoolName])

  const handleSaveName = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    setSavingName(true)
    try {
      await api('/api/settings', { method: 'PUT', body: JSON.stringify({ schoolName: name }) })
      await refresh()
      setSuccess('The school name was saved.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingName(false)
    }
  }

  const handleLogoChosen = async (event) => {
    const file = event.target.files[0]
    event.target.value = '' // lets the same file be chosen again later
    if (!file) return

    setError('')
    setSuccess('')

    // Quick checks here save a slow upload; the server checks again
    if (file.size > 2 * 1024 * 1024) {
      setError('The logo must be 2 MB or smaller.')
      return
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('The logo must be a PNG, JPG or WebP image.')
      return
    }

    const form = new FormData()
    form.append('logo', file)

    setUploading(true)
    try {
      await api('/api/settings/logo', { method: 'POST', body: form })
      await refresh()
      setSuccess('The logo was updated.')
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Settings</h1>
      <p className={styles.intro}>
        The school name and logo appear on the login screen, the menu and the browser tab.
      </p>

      {error && <p className={styles.error}>{error}</p>}
      {success && <p className={styles.success}>{success}</p>}

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>School name</h2>
        <form className={styles.form} onSubmit={handleSaveName}>
          <input
            className={styles.input}
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            required
          />
          <button className={styles.button} type="submit" disabled={savingName}>
            {savingName ? 'Saving...' : 'Save'}
          </button>
        </form>
      </section>

      <section className={styles.card}>
        <h2 className={styles.cardTitle}>Logo</h2>
        <div className={styles.logoRow}>
          <span className={styles.preview}>
            <img className={styles.previewImage} src={logo} alt="Current logo" />
          </span>
          <div>
            <button
              className={styles.button}
              type="button"
              disabled={uploading}
              onClick={() => fileInput.current.click()}
            >
              {uploading ? 'Uploading...' : 'Choose image'}
            </button>
            <p className={styles.hint}>
              PNG, JPG or WebP, up to 2 MB. A square PNG with a transparent background looks best.
            </p>
          </div>
        </div>
        <input
          ref={fileInput}
          className={styles.hiddenInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleLogoChosen}
        />
      </section>
    </div>
  )
}

export default SettingsPage