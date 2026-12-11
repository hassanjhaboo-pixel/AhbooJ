'use client'

// The three card colours with a live preview and a readability check.
// Faint colours are allowed; this only warns, and the save message repeats it.
import { useState } from 'react'
import { contrast, MIN_CONTRAST } from '@/lib/contrast'

type Props = { name: string; bg: string; fg: string; label: string }

function Check({ what, ratio }: { what: string; ratio: number }) {
  const ok = ratio >= MIN_CONTRAST
  return (
    <p className={ok ? 'check-ok' : 'check-warn'}>
      {what}: {ratio}:1, {ok ? 'easy to read' : `hard to read (easy reading starts at ${MIN_CONTRAST}:1). You can still save it.`}
    </p>
  )
}

export function ColourFields({ name, bg: bg0, fg: fg0, label: label0 }: Props) {
  const [bg, setBg] = useState(bg0)
  const [fg, setFg] = useState(fg0)
  const [label, setLabel] = useState(label0)

  return (
    <div className="colour-fields">
      <div className="colors">
        <label>Card colour <input type="color" name="bg_color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
        <label>Text <input type="color" name="fg_color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
        <label>Labels <input type="color" name="label_color" value={label} onChange={(e) => setLabel(e.target.value)} /></label>
      </div>
      <div
        className="card mini"
        aria-label="Preview of the card colours"
        style={{ ['--card-bg' as string]: bg, ['--card-fg' as string]: fg, ['--card-label' as string]: label }}
      >
        <span className="card-business">{name || 'Your business'}</span>
        <div>
          <div className="card-label">Stamps 2 of 6</div>
          <div className="stamps" style={{ ['--cols' as string]: 6 }}>
            {[1, 2, 3, 4, 5, 6].map((i) => <span key={i} className={`stamp${i <= 2 ? ' filled' : ''}`} />)}
          </div>
        </div>
      </div>
      <Check what="Text on the card" ratio={contrast(fg, bg)} />
      <Check what="Labels on the card" ratio={contrast(label, bg)} />
    </div>
  )
}
