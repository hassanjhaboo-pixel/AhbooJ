'use client'

// Visits per day, last 30 days: one series, so bars in the brand colour and no legend.
// Hover or tap a bar to read that day; the readout under the chart says it in words.
import { useState } from 'react'

type Day = { day: string; visits: number }

const fmt = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-TT', { weekday: 'short', day: 'numeric', month: 'short' })

export function VisitsChart({ data }: { data: Day[] }) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((d) => d.visits))
  const W = 300, H = 96, gap = 2
  const bw = (W - gap * (data.length - 1)) / data.length
  const shown = active ?? data.length - 1
  const d = data[shown]
  const total = data.reduce((n, x) => n + x.visits, 0)

  return (
    <figure className="chart">
      <svg
        viewBox={`0 0 ${W} ${H + 2}`}
        role="img"
        aria-label={`Visits per day for the last ${data.length} days, ${total} in all. Busiest day: ${max} visits.`}
        onPointerLeave={() => setActive(null)}
      >
        {data.map((x, i) => {
          const h = x.visits === 0 ? 2 : Math.max(4, (x.visits / max) * H)
          const xPos = i * (bw + gap)
          return (
            <g key={x.day} onPointerEnter={() => setActive(i)} onClick={() => setActive(i)}>
              {/* Wider invisible hit area than the bar itself. */}
              <rect x={xPos - gap / 2} y={0} width={bw + gap} height={H + 2} fill="transparent" />
              <path
                className={`bar${i === shown ? ' on' : ''}${x.visits === 0 ? ' zero' : ''}`}
                d={barPath(xPos, H - h, bw, h, Math.min(4, bw / 2))}
              />
            </g>
          )
        })}
        <line x1={0} x2={W} y1={H + 1} y2={H + 1} className="baseline" />
      </svg>
      <figcaption className="chart-readout" aria-live="polite">
        <strong>{d.visits} visit{d.visits === 1 ? '' : 's'}</strong> {shown === data.length - 1 ? `today, ${fmt(d.day)}` : `on ${fmt(d.day)}`}
      </figcaption>
      <div className="chart-axis" aria-hidden="true"><span>{fmt(data[0].day)}</span><span>Today</span></div>
    </figure>
  )
}

// A bar with rounded top corners, square at the baseline.
function barPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h)
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`
}
