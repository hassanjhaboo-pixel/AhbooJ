'use client'

// The row of stamps on a customer's card. When the count goes up (a stamp at
// the counter, seen on the next refresh), the new stamps press in like a
// rubber stamp. It counts visits, not filled boxes, so a stamp still animates
// when a reward was given in between and the row started again. The last
// visit count seen is kept in this browser tab only.
import { useEffect, useState } from 'react'

type Box = { filled: boolean; mid: boolean; last: boolean }
type Props = { boxes: Box[]; cols: number; visits: number; storageKey: string; ink?: boolean }

export function StampRow({ boxes, cols, visits, storageKey, ink }: Props) {
  const filled = boxes.filter((b) => b.filled).length
  const [fresh, setFresh] = useState<[number, number] | null>(null)

  useEffect(() => {
    const key = `wc-visits:${storageKey}`
    const seen = Number(sessionStorage.getItem(key) ?? NaN)
    if (Number.isFinite(seen) && visits > seen && filled > 0) {
      setFresh([Math.max(0, filled - (visits - seen)), filled])
      // A short buzz on the counter phone (Android) confirms the stamp landed.
      if (ink && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(30)
    }
    sessionStorage.setItem(key, String(visits))
  }, [filled, visits, storageKey, ink])

  return (
    <div className="stamps" style={{ ['--cols' as string]: cols }}>
      {boxes.map((b, i) => {
        const isNew = fresh !== null && i >= fresh[0] && i < fresh[1]
        return (
          <span
            key={`${i}-${isNew ? 'new' : 'old'}`}
            className={`stamp${ink ? ' ink' : ''}${b.filled ? ' filled' : ''}${b.mid ? ' mid' : ''}${b.last ? ' last' : ''}${isNew ? ' pressed' : ''}`}
            style={isNew ? { ['--delay' as string]: `${(i - fresh![0]) * 180}ms` } : undefined}
            aria-hidden="true"
          >
            {!b.filled && b.mid ? '½' : !b.filled && b.last ? '★' : ''}
          </span>
        )
      })}
    </div>
  )
}
