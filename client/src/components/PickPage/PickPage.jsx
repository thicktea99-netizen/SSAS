import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import styles from './PickPage.module.css'
import { studentApi } from '../../lib/studentApi'
import { useBranding } from '../../lib/BrandingContext'
import StudentLogin from '../StudentLogin/StudentLogin'
import CardGrid from '../CardGrid/CardGrid'

// The student's login is remembered in this browser, separately for each link
const storageKey = (token) => `ssas_student_${token}`

const readSession = (token) => {
  try {
    return localStorage.getItem(storageKey(token))
  } catch {
    return null
  }
}

const saveSession = (token, value) => {
  try {
    if (value) localStorage.setItem(storageKey(token), value)
    else localStorage.removeItem(storageKey(token))
  } catch {
    // storage may be blocked; the student simply logs in again next time
  }
}

function PickPage() {
  const { token } = useParams()
  const { logo, schoolName } = useBranding()

  const [linkState, setLinkState] = useState('checking') // checking | valid | invalid | error
  const [batchName, setBatchName] = useState('')
  const [session, setSession] = useState(() => readSession(token))
  const [view, setView] = useState(null)
  const [viewError, setViewError] = useState('')

  const [confirming, setConfirming] = useState(false) // the "are you sure" box
  const [picking, setPicking] = useState(false)
  const [pickError, setPickError] = useState('')
  const [revealed, setRevealed] = useState(null) // the number, shown right after the pick

  // 1. Is this link valid?
  useEffect(() => {
    studentApi(`/api/pick/${token}`)
      .then((result) => {
        setBatchName(result.batchName)
        setLinkState(result.valid ? 'valid' : 'invalid')
      })
      .catch(() => setLinkState('error'))
  }, [token])

  const endSession = () => {
    saveSession(token, null)
    setSession(null)
    setView(null)
    setRevealed(null)
  }

  // Load the student's own view: the face-down cards, or their result once they have picked
  const loadView = () =>
    studentApi(`/api/pick/${token}/me`, { session })
      .then((result) => {
        setView(result)
        setViewError('')
      })
      .catch((err) => {
        if (err.status === 401) endSession()
        else if (err.status === 403) setLinkState('invalid')
        else setViewError(err.message)
      })

  // 2. If the student is logged in, load their view
  useEffect(() => {
    if (linkState !== 'valid' || !session) return
    loadView()
  }, [linkState, session])

  const handleLoggedIn = (newSession) => {
    saveSession(token, newSession)
    setSession(newSession)
  }

  const handleSignOut = async () => {
    try {
      await studentApi(`/api/pick/${token}/logout`, { method: 'POST', session })
    } catch {
      // even if this fails, the student is signed out on this device
    }
    endSession()
  }

  const confirmPick = async () => {
    setPicking(true)
    setPickError('')
    try {
      const result = await studentApi(`/api/pick/${token}/pick`, { method: 'POST', session })
      setConfirming(false)
      setRevealed(result.number)
      loadView() // refresh in the background, behind the reveal screen
    } catch (err) {
      if (err.status === 401) {
        endSession()
        return
      }
      setConfirming(false)
      setPickError(err.message)
      await loadView()
    } finally {
      setPicking(false)
    }
  }

  const choosing = view && !view.result
  const cardsLeft = choosing ? view.cards.total - view.cards.taken : 0

  return (
    <main className={styles.page}>
      <div className={choosing ? `${styles.card} ${styles.cardWide}` : styles.card}>
        <img className={styles.logo} src={logo} alt="" />
        <p className={styles.school}>{schoolName}</p>

        {linkState === 'checking' && <p className={styles.text}>Loading...</p>}

        {linkState === 'error' && (
          <p className={styles.problem}>Could not reach the server. Please check your connection and try again.</p>
        )}

        {linkState === 'invalid' && (
          <>
            <h1 className={styles.title}>This link is not available</h1>
            <p className={styles.text}>
              The link may be switched off, replaced or out of date. Please ask for the current link.
            </p>
          </>
        )}

        {linkState === 'valid' && !session && (
          <>
            <h1 className={styles.title}>Supervisor allocation</h1>
            <p className={styles.text}>{batchName}</p>
            <StudentLogin token={token} onLoggedIn={handleLoggedIn} />
          </>
        )}

        {linkState === 'valid' && session && !view && !viewError && <p className={styles.text}>Loading...</p>}

        {linkState === 'valid' && session && viewError && <p className={styles.problem}>{viewError}</p>}

        {linkState === 'valid' && session && choosing && (
          <>
            <h1 className={styles.title}>Hello, {view.student.fullName}</h1>
            <p className={styles.text}>
              Choose one card. You can only pick once, so take your time.
            </p>
            <p className={styles.left}>{cardsLeft} card{cardsLeft === 1 ? '' : 's'} left</p>

            {pickError && <p className={styles.problem}>{pickError}</p>}

            <CardGrid
              total={view.cards.total}
              taken={view.cards.taken}
              onChoose={() => {
                setPickError('')
                setConfirming(true)
              }}
            />

            <button className={styles.signOut} type="button" onClick={handleSignOut}>
              Sign out
            </button>
          </>
        )}

        {linkState === 'valid' && session && view && view.result && (
          <>
            <h1 className={styles.title}>You picked number {view.result.number}</h1>
            <p className={styles.text}>{view.student.fullName} · {view.student.studentId}</p>
            {view.result.supervisor ? (
              <p className={styles.supervisor}>Your supervisor: {view.result.supervisor.name}</p>
            ) : (
              <p className={styles.text}>Your supervisor is being confirmed. Please check back later.</p>
            )}
            <p className={styles.text}>The full result card comes next.</p>
            <button className={styles.signOut} type="button" onClick={handleSignOut}>
              Sign out
            </button>
          </>
        )}
      </div>

      {confirming && (
        <div className={styles.overlay} onClick={() => !picking && setConfirming(false)}>
          <div className={styles.dialog} onClick={(event) => event.stopPropagation()}>
            <h2 className={styles.dialogTitle}>Pick this card?</h2>
            <p className={styles.text}>You cannot change your pick afterwards.</p>
            <div className={styles.dialogButtons}>
              <button className={styles.signOut} type="button" disabled={picking} onClick={() => setConfirming(false)}>
                Cancel
              </button>
              <button className={styles.confirmButton} type="button" disabled={picking} onClick={confirmPick}>
                {picking ? 'Picking...' : 'Yes, pick it'}
              </button>
            </div>
          </div>
        </div>
      )}

      {revealed !== null && (
        <div className={styles.reveal}>
          <p className={styles.revealHint}>Turning your card over...</p>
          <div className={styles.revealScene}>
            <div className={styles.revealCard}>
              <div className={styles.faceBack}>?</div>
              <div className={styles.faceFront}>{revealed}</div>
            </div>
          </div>
          <p className={styles.revealLabel}>Your number</p>
          <button className={styles.revealButton} type="button" onClick={() => setRevealed(null)}>
            See my supervisor
          </button>
        </div>
      )}
    </main>
  )
}

export default PickPage