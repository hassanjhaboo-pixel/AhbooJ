'use client'

// A search box that updates the list as you type: no Find button needed.
// It changes ?q= in the address, so the server sends the matching list and
// the back button and a page refresh keep the search.
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'

type Props = { placeholder: string; label: string }

export function LiveSearch({ placeholder, label }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [value, setValue] = useState(params.get('q') ?? '')
  const [pending, startTransition] = useTransition()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  function go(q: string) {
    const next = new URLSearchParams(params.toString())
    if (q.trim()) next.set('q', q.trim())
    else next.delete('q')
    const query = next.toString()
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }))
  }

  return (
    <form
      className="live-search"
      role="search"
      onSubmit={(e) => { e.preventDefault(); if (timer.current) clearTimeout(timer.current); go(value) }}
    >
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        enterKeyHint="search"
        onChange={(e) => {
          setValue(e.target.value)
          if (timer.current) clearTimeout(timer.current)
          const q = e.target.value
          timer.current = setTimeout(() => go(q), 180)
        }}
      />
      <span className="live-search-state" aria-live="polite">{pending ? 'Searching' : ''}</span>
    </form>
  )
}
