'use client'

// Add a photo to the business page. Phone photos are several megabytes, so the
// browser shrinks each one to 1600 px before sending (the server redraws it again).
import { startTransition, useActionState, useRef, useState } from 'react'
import type { FormState } from './StateForm'

type Props = { action: (prev: FormState, form: FormData) => Promise<FormState>; full: boolean }

async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('That file could not be opened as a picture.')); i.src = url
    })
    const k = Math.min(1, 1600 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    for (const q of [0.85, 0.7, 0.55]) {
      const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', q))
      if (b && b.size < 950_000) return b
    }
    throw new Error('That picture is too detailed. Try another.')
  } finally { URL.revokeObjectURL(url) }
}

export function PhotoUpload({ action, full }: Props) {
  const [state, run, pending] = useActionState(action, { error: null })
  const [problem, setProblem] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  if (full) return <p className="muted small">That is the most photos a page can show. Remove one to add another.</p>
  return (
    <div className="field">
      <label htmlFor="photo-file">Add a photo</label>
      <input
        id="photo-file" ref={input} type="file" accept="image/png,image/jpeg,image/webp" disabled={pending}
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          setProblem(null)
          try {
            const blob = await shrink(f)
            const form = new FormData(); form.set('photo', new File([blob], 'photo.webp', { type: 'image/webp' }))
            startTransition(() => run(form))
          } catch (err) { setProblem((err as Error).message) }
          if (input.current) input.current.value = ''
        }}
      />
      <span className="hint">Your best work. Photos of people need their OK.</span>
      {pending && <p className="muted small" role="status">Uploading…</p>}
      {(problem || state.error) && <p className="error" role="alert">{problem ?? state.error}</p>}
      {!problem && !state.error && state.message && !pending && <p className="ok" role="status">{state.message}</p>}
    </div>
  )
}
