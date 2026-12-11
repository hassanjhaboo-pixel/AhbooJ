'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const LINKS = [
  { href: '/owner', label: 'Home' },
  { href: '/owner/customers', label: 'Customers' },
  { href: '/owner/card', label: 'Card setup' },
  { href: '/owner/poster', label: 'QR poster' },
]

export function OwnerNav() {
  const path = usePathname()
  return (
    <nav className="owner-nav" aria-label="Owner pages">
      {LINKS.map((l) => {
        const on = l.href === '/owner' ? path === '/owner' : path.startsWith(l.href)
        return <Link key={l.href} href={l.href} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined}>{l.label}</Link>
      })}
    </nav>
  )
}
