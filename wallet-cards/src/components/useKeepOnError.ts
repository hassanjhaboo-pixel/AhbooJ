'use client'

// React clears a form after its server action runs. That is right after a
// success, but after an error it wipes everything the person typed, so a
// mistyped phone number meant filling in the whole form again. This sends
// the form by hand: fields stay as typed on an error, and are cleared (back
// to their saved values) only when the action succeeds.
import { startTransition, useEffect, useRef } from 'react'

export function useKeepOnError<S extends { error: string | null }>(state: S, formAction: (form: FormData) => void) {
  const ref = useRef<HTMLFormElement>(null)
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current && !state.error) ref.current?.reset()
    sent.current = false
  }, [state])

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter)
    sent.current = true
    startTransition(() => formAction(form))
  }
  return { ref, onSubmit }
}
