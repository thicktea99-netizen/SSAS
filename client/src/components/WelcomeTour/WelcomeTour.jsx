import { useEffect, useState } from 'react'
import styles from './WelcomeTour.module.css'
import { STEPS, StepIcon } from './tourSteps'

const STORAGE_KEY = 'ssas_tour_seen'

// Has this browser already seen the tour?
export function tourSeen() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'yes'
  } catch {
    return true // if storage is blocked, never pop up on every visit
  }
}

function markTourSeen() {
  try {
    localStorage.setItem(STORAGE_KEY, 'yes')
  } catch {
    // storage may be blocked; the tour simply is not remembered
  }
}

// onClose(goToBatches): goToBatches is true when the last button was used
function WelcomeTour({ onClose }) {
  const [index, setIndex] = useState(-1) // -1 is the welcome card, 0 to 6 are the steps

  const finish = (goToBatches = false) => {
    markTourSeen()
    onClose(goToBatches)
  }

  // Esc closes the tour
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') finish(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const intro = index === -1
  const step = intro ? null : STEPS[index]
  const last = index === STEPS.length - 1

  return (
    <div className={styles.overlay} onClick={() => finish(false)}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Welcome tour"
        onClick={(event) => event.stopPropagation()}
      >
        <button className={styles.close} type="button" aria-label="Close the tour" onClick={() => finish(false)}>
          ×
        </button>

        <div className={styles.card} key={index}>
          <div className={styles.icon}>
            <StepIcon name={intro ? 'welcome' : step.icon} size={34} />
          </div>

          {intro ? (
            <>
              <h2 className={styles.title}>Welcome to SSAS</h2>
              <p className={styles.text}>
                Would you like a quick tour? In {STEPS.length} short steps, we will show you how to run a fair
                supervisor draw from start to finish.
              </p>
            </>
          ) : (
            <>
              <p className={styles.stepLabel}>
                Step {index + 1} of {STEPS.length}
              </p>
              <h2 className={styles.title}>{step.title}</h2>
              <p className={styles.text}>{step.text}</p>
            </>
          )}
        </div>

        {!intro && (
          <div className={styles.dots} aria-hidden="true">
            {STEPS.map((item, position) => (
              <span key={item.title} className={position === index ? styles.dotActive : styles.dot} />
            ))}
          </div>
        )}

        <div className={styles.buttons}>
          {intro ? (
            <>
              <button className={styles.secondary} type="button" onClick={() => finish(false)}>
                Skip
              </button>
              <button className={styles.primary} type="button" onClick={() => setIndex(0)}>
                Take the tour
              </button>
            </>
          ) : (
            <>
              <button className={styles.secondary} type="button" onClick={() => setIndex(index - 1)}>
                Back
              </button>
              {last ? (
                <button className={styles.primary} type="button" onClick={() => finish(true)}>
                  Go to Batches
                </button>
              ) : (
                <button className={styles.primary} type="button" onClick={() => setIndex(index + 1)}>
                  Next
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default WelcomeTour