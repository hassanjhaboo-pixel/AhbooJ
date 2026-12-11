import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { LeadList } from '@/components/LeadList'
import { StateForm } from '@/components/StateForm'
import { shortDate, standing } from '@/lib/billing'
import { money, rateForClientNumber } from '@/lib/commission'
import { clientsOf, getContractor, listLeads, nextClientNumber, payoutsFor } from '@/lib/contractors'
import { showPhone } from '@/lib/dashboard'
import { today } from '@/lib/payments'
import { requireOperator } from '@/lib/session'
import {
  contractorActiveAction, contractorLinkAction, extendLeadAction, leadStageAdminAction, logoutContractorAction, payoutAction, releaseLeadAction,
} from '../../actions'

export const metadata: Metadata = { title: 'Contractor', robots: { index: false } }

export default async function ContractorPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperator()
  const { id } = await params
  const k = await getContractor(id)
  if (!k) notFound()
  const [clients, leads, payouts, nextN] = await Promise.all([clientsOf(k.id), listLeads({ contractorId: k.id }), payoutsFor(k.id), nextClientNumber(k.id)])
  const t = today()

  return (
    <main className="owner-main narrow">
      <Link href="/admin/contractors" className="back">All contractors</Link>
      <div>
        <h1 className="title">{k.name}</h1>
        <p className="muted">{showPhone(k.phone)} · {k.active ? (k.ready ? 'has a login' : 'has not set a password yet') : 'switched off'}</p>
      </div>

      <section className="panel figures" aria-label="Commission">
        <dl>
          <div><dt>Owed to them now</dt><dd>{money(k.owed)}</dd></div>
          <div><dt>Earned, last 30 days</dt><dd>{money(k.earned_30d)}</dd></div>
          <div><dt>Earned in all / paid out</dt><dd className="small-dd">{money(k.earned)} / {money(k.paid_out)}</dd></div>
          <div><dt>Their next paying client</dt><dd className="small-dd">number {nextN}, at {Math.round(rateForClientNumber(nextN) * 100)}%</dd></div>
        </dl>
      </section>

      <section className="panel">
        <h2>Pay them</h2>
        <StateForm action={payoutAction.bind(null, k.id)} submit="Save payout" busy="Saving…">
          <div className="pair">
            <div className="field">
              <label htmlFor="amount">Amount, TT$</label>
              <input id="amount" name="amount" type="number" min={1} step="0.01" inputMode="decimal" required defaultValue={k.owed > 0 ? k.owed : undefined} />
            </div>
            <div className="field">
              <label htmlFor="note">Note (optional)</label>
              <input id="note" name="note" maxLength={200} placeholder="e.g. bank transfer" />
            </div>
          </div>
        </StateForm>
        {payouts.length > 0 && (
          <ul className="list compact">
            {payouts.map((p) => (
              <li key={p.id} className="list-item"><span>{shortDate(p.paid_on)}{p.note ? ` · ${p.note}` : ''}</span><span className="strong">{money(p.amount)}</span></li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Their clients <span className="count">{clients.length}</span></h2>
        {clients.length === 0 ? <p className="muted">None yet.</p> : (
          <ul className="list compact">
            {clients.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/b/${c.id}`} className="list-item">
                  <div>
                    <div className="strong">{c.client_number ? `${c.client_number}. ` : ''}{c.name}</div>
                    <div className="muted small">
                      {c.commission_rate !== null ? `${Math.round(c.commission_rate * 100)}% · ${Math.min(c.months_paid, 12)} of 12 months paid` : 'Not paying yet'}
                      {' · '}{standing(c, t).text}
                    </div>
                  </div>
                  <span className="muted small nowrap">{money(c.earned)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Their leads</h2>
        <LeadList leads={leads} stageAction={leadStageAdminAction} extendAction={extendLeadAction} releaseAction={releaseLeadAction} />
      </section>

      <section className="panel">
        <h2>Login</h2>
        {k.active && <StateForm action={contractorLinkAction.bind(null, k.id)} submit={k.ready ? 'Make password reset link' : 'Make login link'} busy="Making link…" />}
        <StateForm action={logoutContractorAction.bind(null, k.id)} submit="Log them out everywhere" busy="Logging out…" secondary />
        <form action={contractorActiveAction.bind(null, k.id, !k.active)}>
          <button className="btn secondary">{k.active ? 'Switch off' : 'Switch back on'}</button>
        </form>
        <p className="hint">
          Switching off logs them out and frees their held leads for others. Clients they brought in stay theirs: those clients' payments keep earning them commission until each client's 12 paid months are used, and what they earned stays owed.
        </p>
      </section>
    </main>
  )
}
