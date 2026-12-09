import Link from 'next/link'
import { PageWrapper } from '@/components/layout/PageWrapper'
import { balanceOf, db, formatPhone, getSettings, lastPurchase, siteOrigin, type LoyaltyCard, type StampRow } from '@/lib/loyalty/server'
import { SettingsForm } from './SettingsForm'

export const dynamic = 'force-dynamic'

type Row = {
  card: LoyaltyCard
  balance: number
  last: string | null
  days: number | null
  remindedRecently: boolean
  birthdayMonth: number | null
}

const DAY = 24 * 60 * 60 * 1000

export default async function LoyaltyPage() {
  let settings
  try {
    settings = await getSettings()
  } catch (e) {
    return (
      <PageWrapper>
        <h1 className="font-display text-2xl font-bold mb-3">Loyalty</h1>
        <p className="max-w-xl">{(e as Error).message}</p>
      </PageWrapper>
    )
  }

  const supabase = db()
  const weekAgo = new Date(Date.now() - 7 * DAY).toISOString()
  const [{ data: cards }, { data: stamps }, { data: reminders }, origin] = await Promise.all([
    supabase.from('loyalty_cards').select('*').order('created_at', { ascending: false }),
    supabase.from('loyalty_stamps').select('*').order('created_at', { ascending: true }),
    supabase.from('loyalty_reminders').select('card_id').gte('sent_at', weekAgo),
    siteOrigin(),
  ])

  const allCards = (cards as LoyaltyCard[] | null) ?? []
  const allStamps = (stamps as StampRow[] | null) ?? []
  const recent = new Set(((reminders as { card_id: string }[] | null) ?? []).map(r => r.card_id))

  const customerIds = allCards.map(c => c.customer_id)
  const { data: customers } = customerIds.length
    ? await supabase.from('customers').select('id, birthday_month').in('id', customerIds)
    : { data: [] as { id: string; birthday_month: number | null }[] }
  const birthdays = new Map(((customers as { id: string; birthday_month: number | null }[] | null) ?? []).map(c => [c.id, c.birthday_month]))

  const byCard = new Map<string, StampRow[]>()
  for (const s of allStamps) byCard.set(s.card_id, [...(byCard.get(s.card_id) ?? []), s])

  const now = Date.now()
  const rows: Row[] = allCards.map(card => {
    const list = byCard.get(card.id) ?? []
    const last = lastPurchase(list)
    return {
      card,
      balance: balanceOf(list),
      last,
      days: last ? Math.floor((now - new Date(last).getTime()) / DAY) : null,
      remindedRecently: recent.has(card.id),
      birthdayMonth: birthdays.get(card.customer_id) ?? null,
    }
  })

  const thisMonth = new Date()
  const monthStart = new Date(thisMonth.getFullYear(), thisMonth.getMonth(), 1).getTime()
  const inMonth = (iso: string) => new Date(iso).getTime() >= monthStart
  const currentMonth = thisMonth.getMonth() + 1

  const consented = rows.filter(r => r.card.consent_at)
  const due = consented.filter(r => r.days !== null && r.days >= settings.rebook_days && r.days < settings.lapsed_days && !r.remindedRecently)
  const lapsed = consented.filter(r => r.days !== null && r.days >= settings.lapsed_days && !r.remindedRecently)
  const birthdayRows = consented.filter(r => r.birthdayMonth === currentMonth && !r.remindedRecently)
  const ready = rows.filter(r => r.balance >= settings.stamps_needed)

  const stats = [
    { label: 'Cards', value: allCards.length, note: `${allCards.filter(c => inMonth(c.created_at)).length} joined this month` },
    { label: 'Stamps this month', value: allStamps.filter(s => s.kind === 'stamp' && inMonth(s.created_at)).length, note: 'paid purchases' },
    { label: 'Rewards given this month', value: allStamps.filter(s => s.kind === 'redeem' && inMonth(s.created_at)).length, note: `${ready.length} ready to claim now` },
    { label: 'Referrals paid', value: allCards.filter(c => c.referral_paid).length, note: 'friends who bought' },
  ]

  return (
    <PageWrapper>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold">Loyalty cards</h1>
          <p className="text-sm mt-1">Customers join by scanning your counter QR. Staff stamp cards at <a className="underline underline-offset-4 font-semibold" href={`${origin}/stamp`} target="_blank" rel="noopener noreferrer">{origin.replace(/^https?:\/\//, '')}/stamp</a>.</p>
        </div>
        <Link href="/join/poster" target="_blank" className="rounded-lg bg-espresso px-4 py-2.5 text-sm font-semibold text-cream hover:bg-terracotta hover:text-espresso active:translate-y-px">
          Print counter QR
        </Link>
      </div>

      {!settings.staff_pin_hash && (
        <p className="rounded-lg bg-espresso text-cream px-4 py-3 mb-6 text-sm font-medium">
          Set a staff PIN in Settings below before staff can stamp cards.
        </p>
      )}

      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 mb-10">
        {stats.map(s => (
          <div key={s.label} className="border-t-2 border-espresso pt-2">
            <dt className="text-sm font-semibold">{s.label}</dt>
            <dd className="font-display text-3xl font-bold">{s.value}</dd>
            <dd className="text-sm">{s.note}</dd>
          </div>
        ))}
      </dl>

      <div className="grid lg:grid-cols-[1fr_380px] gap-10">
        <div className="space-y-10">
          <NudgeList
            title={`Due for a nudge (${due.length})`}
            empty={`Nobody is due. Customers show here ${settings.rebook_days} days after their last purchase.`}
            rows={due}
            kind="due"
          />
          <NudgeList
            title={`Birthdays this month (${birthdayRows.length})`}
            empty="No birthdays this month among customers who said yes to messages."
            rows={birthdayRows}
            kind="birthday"
          />
          <NudgeList
            title={`Gone quiet (${lapsed.length})`}
            empty={`Nobody has been away ${settings.lapsed_days} days or more.`}
            rows={lapsed}
            kind="lapsed"
          />
          <p className="text-sm">
            Only customers who ticked the WhatsApp box at sign-up are listed. Tapping a name opens WhatsApp with the message typed in. It also hides them here for 7 days.
            {rows.length - consented.length > 0 && ` ${rows.length - consented.length} card holders did not opt in.`}
          </p>

          <section>
            <h2 className="font-display text-xl font-bold mb-3">All cards</h2>
            {rows.length === 0 ? (
              <p>No cards yet. Print the counter QR and put it where customers pay.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b-2 border-espresso text-left">
                      <th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Phone</th><th className="py-2 pr-3">Stamps</th><th className="py-2 pr-3">Last purchase</th><th className="py-2">Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.card.id} className="border-b border-espresso/15">
                        <td className="py-2 pr-3 font-semibold">{r.card.display_name}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">{formatPhone(r.card.phone)}</td>
                        <td className="py-2 pr-3">{r.balance} / {settings.stamps_needed}{r.balance >= settings.stamps_needed ? ', reward ready' : ''}</td>
                        <td className="py-2 pr-3">{r.days === null ? 'None yet' : r.days === 0 ? 'Today' : `${r.days} days ago`}</td>
                        <td className="py-2 whitespace-nowrap">{new Date(r.card.created_at).toLocaleDateString('en-TT', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside>
          <h2 className="font-display text-xl font-bold mb-3">Settings</h2>
          <SettingsForm settings={{ ...settings, staff_pin_hash: settings.staff_pin_hash ? 'set' : null }} />
        </aside>
      </div>
    </PageWrapper>
  )
}

function NudgeList({ title, empty, rows, kind }: { title: string; empty: string; rows: Row[]; kind: 'due' | 'lapsed' | 'birthday' }) {
  return (
    <section>
      <h2 className="font-display text-xl font-bold mb-3">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm">{empty}</p>
      ) : (
        <ul className="divide-y divide-espresso/15 border-y border-espresso/15">
          {rows.map(r => (
            <li key={r.card.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold">{r.card.display_name}</p>
                <p className="text-sm">
                  {r.days === null ? 'No purchases yet' : `Last purchase ${r.days} days ago`}, {r.balance} stamps
                </p>
              </div>
              <a
                href={`/loyalty/remind/${r.card.id}?kind=${kind}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border-2 border-espresso px-4 py-2 text-sm font-semibold hover:bg-espresso hover:text-cream active:translate-y-px"
              >
                Send on WhatsApp
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
