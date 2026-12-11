import type { Metadata } from 'next'
import Link from 'next/link'
import { CustomerRows } from '@/components/CustomerRows'
import { customerList, listCounts, type ListName } from '@/lib/dashboard'
import { requireOwner } from '@/lib/session'
import { getCardSetup } from '@/lib/cardsetup'
import { logOwnerMessageAction } from '../actions'

export const metadata: Metadata = { title: 'Customers', robots: { index: false } }

type Props = { searchParams: Promise<{ list?: string; q?: string }> }

export default async function CustomersPage({ searchParams }: Props) {
  const me = await requireOwner()
  const sp = await searchParams
  const list: ListName = sp.list === 'due' || sp.list === 'quiet' ? sp.list : 'all'
  const q = typeof sp.q === 'string' ? sp.q : ''
  const [counts, rows, setup] = await Promise.all([listCounts(me.business_id), customerList(me.business_id, list, { q }), getCardSetup(me.business_id)])
  if (!setup) throw new Error('Business setup missing')

  const tabs: { key: ListName; label: string }[] = [
    { key: 'due', label: `Due back (${counts.due})` },
    { key: 'quiet', label: `Gone quiet (${counts.quiet})` },
    { key: 'all', label: `Everyone (${counts.all})` },
  ]
  const explain = {
    due: `Last in ${counts.rebook_days} or more days ago. Longest wait first.`,
    quiet: `Not in for ${counts.lapsed_days} days or more. Most recent first.`,
    all: 'Most recent first.',
  }[list]

  return (
    <main className="page">
      <Link href="/owner" className="back">Back</Link>
      <h1 className="title">Customers</h1>
      <nav className="tabs" aria-label="Lists">
        {tabs.map((t) => (
          <Link key={t.key} href={`/owner/customers?list=${t.key}`} className={`tab${t.key === list ? ' on' : ''}`} aria-current={t.key === list ? 'page' : undefined}>
            {t.label}
          </Link>
        ))}
      </nav>
      <form className="inline-form" action="/owner/customers">
        <input type="hidden" name="list" value={list} />
        <input name="q" defaultValue={q} placeholder="Find by name or last 4 digits" aria-label="Find a customer" />
        <button className="btn secondary">Find</button>
      </form>
      <p className="muted small">{explain}</p>
      <CustomerRows setup={setup} log={logOwnerMessageAction} rows={rows} empty={q ? 'Nobody matches that.' : list === 'all' ? 'No customers yet. Share your join QR code to get the first ones.' : 'Nobody on this list right now.'} />
      {rows.length === 200 && <p className="muted small">Showing the first 200. Search to find someone else.</p>}
    </main>
  )
}
