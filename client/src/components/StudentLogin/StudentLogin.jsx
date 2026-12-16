import { useState } from 'react'
import styles from './StudentLogin.module.css'
import { studentApi } from '../../lib/studentApi'

function StudentLogin({ token, onLoggedIn }) {
  const [studentId, setStudentId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const result = await studentApi(`/api/pick/${token}/login`, {
        method: 'POST',
        body: JSON.stringify({ studentId }),
      })
      onLoggedIn(result.session)
    } catch (err) {
      const triesLeft = err.body?.triesLeft
      setError(
        triesLeft !== undefined && triesLeft > 0
          ? `${err.message} You have ${triesLeft} ${triesLeft === 1 ? 'try' : 'tries'} left.`
          : err.message
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <label className={styles.label}>
        Enter your Student ID
        <input
          className={styles.input}
          type="text"
          value={studentId}
          onChange={(event) => setStudentId(event.target.value.toUpperCase().replace(/\s+/g, ''))}
          placeholder="SOH********"
          maxLength={30}
          autoComplete="off"
          autoCapitalize="characters"
          required
          autoFocus
        />
      </label>

      {error && <p className={styles.error}>{error}</p>}

      <button className={styles.button} type="submit" disabled={busy}>
        {busy ? 'Checking...' : 'Continue'}
      </button>
    </form>
  )
}

export default StudentLogin