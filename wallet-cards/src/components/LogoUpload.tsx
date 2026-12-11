'use client'

// Pick a logo from the phone or computer. Before anything is sent, the
// picture is tidied in the browser: the plain border around the mark is
// trimmed (so a small mark on a big background still fills the square on
// the card), it is made square, and shrunk to 512 x 512. The preview shows
// it at the size customers will see it.
import { startTransition, useActionState, useEffect, useRef, useState } from 'react'
import type { FormState } from './StateForm'

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>
  removeAction: (prev: FormState) => Promise<FormState>
  current: string | null
  cardColour: string
  textColour: string
  name: string
}

const SIZE = 512
const MAX_BYTES = 380_000

async function tidy(file: File, trim: boolean): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('That file could not be opened as a picture.'))
      i.src = url
    })
    // Work on a copy no bigger than 1024 px, which is plenty to find the edges.
    const scale = Math.min(1, 1024 / Math.max(img.width, img.height))
    const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale))
    const work = document.createElement('canvas')
    work.width = w; work.height = h
    const wc = work.getContext('2d', { willReadFrequently: true })!
    wc.drawImage(img, 0, 0, w, h)
    const px = wc.getImageData(0, 0, w, h).data

    // The background is whatever the four corners agree on.
    const at = (x: number, y: number) => { const o = (y * w + x) * 4; return [px[o], px[o + 1], px[o + 2], px[o + 3]] }
    const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)]
    const bg = [0, 1, 2, 3].map((k) => Math.round(corners.reduce((s, c) => s + c[k], 0) / 4))
    const clear = bg[3] < 128

    let box = { x0: 0, y0: 0, x1: w - 1, y1: h - 1 }
    if (trim) {
      let x0 = w, y0 = h, x1 = -1, y1 = -1
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const o = (y * w + x) * 4
          const differs = clear
            ? px[o + 3] > 24
            : Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) > 60
          if (differs) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
        }
      }
      if (x1 >= 0) box = { x0, y0, x1, y1 }
    }

    // Square around the mark, with a little breathing room.
    const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1
    const side = Math.max(bw, bh) * (trim ? 1.2 : 1)
    const out = document.createElement('canvas')
    out.width = SIZE; out.height = SIZE
    const oc = out.getContext('2d')!
    if (!clear) { oc.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`; oc.fillRect(0, 0, SIZE, SIZE) }
    const k = SIZE / side
    oc.imageSmoothingQuality = 'high'
    oc.drawImage(work, box.x0, box.y0, bw, bh, (SIZE - bw * k) / 2, (SIZE - bh * k) / 2, bw * k, bh * k)

    const blob = (type: string, q?: number) => new Promise<Blob | null>((r) => out.toBlob(r, type, q))
    let result = await blob('image/png')
    if (!result || result.size > MAX_BYTES) result = await blob('image/webp', 0.9)
    if (!result || result.size > MAX_BYTES) result = await blob('image/jpeg', 0.88)
    if (!result || result.size > MAX_BYTES) throw new Error('That picture is too detailed to use as a logo. Try a simpler one.')
    return result
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function LogoUpload({ action, removeAction, current, cardColour, textColour, name }: Props) {
  const [state, formAction, pending] = useActionState(action, { error: null })
  const [removed, removeFormAction, removing] = useActionState(removeAction, { error: null })
  const [file, setFile] = useState<File | null>(null)
  const [trim, setTrim] = useState(true)
  const [ready, setReady] = useState<{ blob: Blob; url: string } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!file) return
    let gone = false
    setProblem(null)
    tidy(file, trim)
      .then((blob) => { if (!gone) setReady((old) => { if (old) URL.revokeObjectURL(old.url); return { blob, url: URL.createObjectURL(blob) } }) })
      .catch((e: Error) => { if (!gone) { setReady(null); setProblem(e.message) } })
    return () => { gone = true }
  }, [file, trim])

  // Once saved, start fresh so the page shows the logo as it now is.
  useEffect(() => {
    if (state.message && !state.error) {
      setFile(null); setReady(null)
      if (input.current) input.current.value = ''
    }
  }, [state])

  function save() {
    if (!ready) return
    const form = new FormData()
    const ext = ready.blob.type.split('/')[1] ?? 'png'
    form.set('logo', new File([ready.blob], `logo.${ext}`, { type: ready.blob.type }))
    startTransition(() => formAction(form))
  }

  const shown = ready?.url ?? current
  return (
    <div className="logo-upload">
      <div className="logo-preview" style={{ background: cardColour, color: textColour }} aria-label="How it looks on the card">
        {shown ? <img src={shown} alt="" className="card-logo" /> : <span className="card-logo letter">{name.trim()[0]?.toUpperCase()}</span>}
        <span className="card-business">{name}</span>
      </div>
      {shown && <img src={shown} alt="Logo, larger" className="logo-big" />}

      <div className="field">
        <label htmlFor="logo-file">{current ? 'Change the logo' : 'Upload a logo'}</label>
        <input id="logo-file" ref={input} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <span className="hint">A PNG, JPG or WebP picture. A simple square mark without words works best: the name is already printed next to it.</span>
      </div>
      {file && (
        <label className="check">
          <input type="checkbox" checked={trim} onChange={(e) => setTrim(e.target.checked)} />
          <span>Trim the empty space around it, so it fills the square</span>
        </label>
      )}
      {problem && <p className="error" role="alert">{problem}</p>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.message && !file && <p className="ok" role="status">{state.message}</p>}
      {removed.message && !current && !file && <p className="ok" role="status">{removed.message}</p>}
      {file && (
        <button type="button" className="btn" disabled={!ready || pending} onClick={save}>
          {pending ? 'Saving…' : 'Save this logo'}
        </button>
      )}
      {current && !file && (
        <form action={removeFormAction}>
          <button className="btn secondary" disabled={removing}>{removing ? 'Removing…' : 'Remove the logo'}</button>
        </form>
      )}
    </div>
  )
}
