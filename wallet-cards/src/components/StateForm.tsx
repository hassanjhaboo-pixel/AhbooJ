'use client'

// A form that sends to a server action and shows its answer under the fields:
// an error, a confirmation, or a link to copy and send on WhatsApp.
import { useActionState, useState } from 'react'
import { useKeepOnError } from './useKeepOnError'

export type FormState = {
  error: string | null
  message?: string | null
  link?: string | null
  shareHref?: string | null
}

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>
  submit: string
  busy?: string
  children?: React.ReactNode
  secondary?: boolean
}

export function StateForm({ action, submit, busy, children, secondary }: Props) {
  const [state, formAction, pending] = useActionState(action, { error: null })
  const [copied, setCopied] = useState(false)
  const keep = useKeepOnError(state, formAction)

  return (
    <form ref={keep.ref} onSubmit={keep.onSubmit} className="form">
      {children}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.message && <p className="ok" role="status">{state.message}</p>}
      {state.link && (
        <div className="linkbox">
          <code>{state.link}</code>
          <div className="pair">
            <button
              type="button"
              className="btn secondary"
              onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopied(true))}
            >
              {copied ? 'Copied' : 'Copy link'}
            </button>
            {state.shareHref && (
              <a className="btn" href={state.shareHref} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
            )}
          </div>
        </div>
      )}
      <button className={`btn${secondary ? ' secondary' : ''}`} disabled={pending}>
        {pending ? (busy ?? 'Working…') : submit}
      </button>
    </form>
  )
}
