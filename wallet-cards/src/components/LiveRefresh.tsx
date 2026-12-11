'use client'

// Keeps the customer's card up to date without them refreshing: while the
// card is on screen it asks every few seconds whether anything changed, and
// reloads the card when it has. It stops asking while the phone is locked or
// the tab is hidden.
import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'

export function LiveRefresh({ url, version, every = 5000 }: { url: string; version: string; every?: number }) {
  const router = useRouter()
  const current = useRef(version)
  current.current = version

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | null = null
    async function check() {
      if (stopped || document.visibilityState !== 'visible') return
      try {
        const res = await fetch(url, { cache: 'no-store' })
        if (res.ok) {
          const { v } = (await res.json()) as { v: string }
          if (v && v !== current.current) router.refresh()
        }
      } catch { /* offline for a moment: try again next round */ }
      if (!stopped) timer = setTimeout(check, every)
    }
    const onShow = () => { if (document.visibilityState === 'visible') { if (timer) clearTimeout(timer); check() } }
    timer = setTimeout(check, every)
    document.addEventListener('visibilitychange', onShow)
    return () => { stopped = true; if (timer) clearTimeout(timer); document.removeEventListener('visibilitychange', onShow) }
  }, [url, every, router])

  return null
}
