import { useMemo } from 'react'
import styles from './CardGrid.module.css'

// Fisher-Yates shuffle using secure randomness
function shuffle(list) {
  const copy = [...list]
  const random = new Uint32Array(1)
  for (let i = copy.length - 1; i > 0; i--) {
    crypto.getRandomValues(random)
    const j = random[0] % (i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// Identical face-down cards. The numbers are never sent to the page, and which
// positions look taken is random and changes every time the page loads.
function CardGrid({ total, taken, onChoose }) {
  const cards = useMemo(
    () => shuffle(Array.from({ length: total }, (_, index) => index < taken)),
    [total, taken]
  )

  return (
    <div className={styles.grid}>
      {cards.map((isTaken, index) => (
        <button
          key={index}
          type="button"
          className={isTaken ? styles.taken : styles.free}
          disabled={isTaken}
          onClick={onChoose}
          aria-label={isTaken ? 'Card taken' : 'Face-down card'}
        >
          {isTaken ? '✓' : '?'}
        </button>
      ))}
    </div>
  )
}

export default CardGrid