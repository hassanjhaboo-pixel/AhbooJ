import type { Metadata } from 'next'
import Link from 'next/link'
import { shortDate } from '@/lib/billing'
import { money } from '@/lib/commission'
import { METHOD_LABEL, moneyOverview, recentPayments } from '@/lib/payments'
import { requireOperator } from '@/lib/session'

export const metadata: Metadata = { title: 'Payments', robots: { index: false } }

export default async function PaymentsPage() {
  await requireOperator()
  const [payments, m] = await Promise.all([recentPayments(100), moneyOverview()])

  return (
    <main className="owner-main narrow">
      <h1 className="title">Payments</h1>
      <p className="muted">To record one, open the client and use Record a payment. Contractors are paid from their own page.</p>

      <section className="panel figures" aria-label="Totals">
        <dl>
          <div><dt>Received in the last 30 days</dt><dd>{money(m.received_30d)}</dd></div>
          <div><dt>Owed to contractors</dt><dd>{money(m.owed)}</dd></div>
        </dl>
      </section>

      <section className="panel">
        <h2>Latest payments</h2>
        {payments.length === 0 ? <p className="muted">No payments recorded yet.</p> : (
          <ul className="list compact">
            {payments.map((p) => (
              <li key={p.id}>
                <Link href={`/admin/b/${p.business_id}#pay`} className="list-item">
                  <div>
                    <div className="strong">{p.business_name}</div>
                    <div className="muted small">
                      {shortDate(p.paid_on)} · {METHOD_LABEL[p.method] ?? p.method} · {p.months} month{p.months === 1 ? '' : 's'}, to {shortDate(p.covers_to)}
                      {p.contractor_name ? ` · ${money(p.commission)} to ${p.contractor_name}` : ''}
                    </div>
                  </div>
                  <span className="strong nowrap">{money(p.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
