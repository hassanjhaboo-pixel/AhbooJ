'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

// The row of tabs under a coloured page header (owner, operator, contractor).
// The first link is the home tab: it is only marked when you are exactly on it.
export function TabNav({ links, label }: { links: { href: string; label: string }[]; label: string }) {
  const path = usePathname()
  return (
    <nav className="owner-nav" aria-label={label}>
      {links.map((l, i) => {
        const on = i === 0 ? path === l.href || (l.href === '/admin' && path.startsWith('/admin/b')) : path.startsWith(l.href)
        return <Link key={l.href} href={l.href} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined}>{l.label}</Link>
      })}
    </nav>
  )
}
