import type { Metadata } from 'next'
import Link from 'next/link'
import { CustomerRows } from '@/components/CustomerRows'
import { LiveSearch } from '@/components/LiveSearch'
import { customerList, listCounts, perkCounts, type ListName } from '@/lib/dashboard'
import { Explain } from '@/components/Explain'
import type { MessageKind } from '@/lib/compose'
import { requireOwner } from '@/lib/session'
import { getCardSetup } from '@/lib/cardsetup'
import { logOwnerMessageAction } from '../actions'

export const metadata: Metadata = { title: 'Customers', robots: { index: false } }

type Props = { searchParams: Promise<{ list?: string; q?: string }> }

export default async function CustomersPage({ searchParams }: Props) {
  const me = await requireOwner()
  const sp = await searchParams
  const LISTS: ListName[] = ['due', 'quiet', 'birthday', 'anniversary', 'once', 'all']
  const list: ListName = LISTS.find((l) => l === sp.list) ?? 'all'
  const q = typeof sp.q === 'string' ? sp.q : ''
  const [counts, rows, setup, perks] = await Promise.all([listCounts(me.business_id), customerList(me.business_id, list, { q }), getCardSetup(me.business_id), perkCounts(me.business_id)])
  if (!setup) throw new Error('Business setup missing')

  const tabs: { key: ListName; label: string }[] = [
    { key: 'due', label: `Due back (${counts.due})` },
    { key: 'quiet', label: `Gone quiet (${counts.quiet})` },
    { key: 'birthday', label: `Birthdays (${perks.birthday})` },
    { key: 'anniversary', label: `Anniversaries (${perks.anniversary})` },
    { key: 'once', label: `Came once (${perks.once})` },
    { key: 'all', label: `Everyone (${counts.all})` },
  ]
  const listKind: Partial<Record<ListName, MessageKind>> = { birthday: 'birthday', anniversary: 'anniversary', once: 'second' }
  const explain = {
    due: `Last in ${counts.rebook_days} or more days ago. Longest wait first.`,
    quiet: `Not in for ${counts.lapsed_days} days or more. Most recent first.`,
    birthday: 'Birthdays this month. Treats not used yet first.',
    anniversary: 'A year or more with your card, in the next 14 days.',
    once: 'One visit so far, 3 or more days ago, not gone quiet yet.',
    all: 'Most recent first.',
  }[list]

  return (
    <main className="owner-main narrow">
      <h1 className="title">Customers</h1>
      <nav className="tabs" aria-label="Lists">
        {tabs.map((t) => (
          <Link key={t.key} href={`/owner/customers?list=${t.key}`} className={`tab${t.key === list ? ' on' : ''}`} aria-current={t.key === list ? 'page' : undefined}>
            {t.label}
          </Link>
        ))}
      </nav>
      <LiveSearch placeholder="Find by name or last 4 digits" label="Find a customer" />
      <p className="muted small">{explain}</p>
      <Explain>Each list shows the message that fits it. Due back gets a rebook message, gone quiet a win-back, birthdays a birthday message, and so on. Tap Send, check the words in WhatsApp, then press send. People who said no to messages have no button.</Explain>
      <CustomerRows setup={setup} log={logOwnerMessageAction} kind={listKind[list]} rows={rows} empty={q ? 'Nobody matches that.' : list === 'all' ? 'No customers yet. Share your join QR code to get the first ones.' : 'Nobody on this list right now.'} />
      {rows.length === 200 && <p className="muted small">Showing the first 200. Search to find someone else.</p>}
    </main>
  )
}
