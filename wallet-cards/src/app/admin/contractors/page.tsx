import type { Metadata } from 'next'
import Link from 'next/link'
import { StateForm } from '@/components/StateForm'
import { money } from '@/lib/commission'
import { listContractors } from '@/lib/contractors'
import { requireOperator } from '@/lib/session'
import { addContractorAction } from '../actions'

export const metadata: Metadata = { title: 'Contractors', robots: { index: false } }

export default async function ContractorsPage() {
  await requireOperator()
  const contractors = await listContractors()

  return (
    <main className="owner-main narrow">
      <h1 className="title">Contractors</h1>
      <p className="muted">
        They earn 25% of a client&apos;s payments for the client&apos;s first 12 paid months, and 75% on every 4th client
        (the 4th, 8th, 12th and so on, counted when each client first pays).
      </p>

      {contractors.length > 0 && (
        <ul className="list">
          {contractors.map((k) => (
            <li key={k.id}>
              <Link href={`/admin/contractors/${k.id}`} className="list-item">
                <div>
                  <div className="strong">{k.name}{!k.active && <span className="tag plain">Switched off</span>}</div>
                  <div className="muted small">
                    {k.paying_clients} paying client{k.paying_clients === 1 ? '' : 's'} of {k.clients} · {k.open_leads} lead{k.open_leads === 1 ? '' : 's'} held
                    {!k.ready ? ' · has not logged in yet' : ''}
                  </div>
                </div>
                <div className="numbers">
                  <span><b>{money(k.owed)}</b> owed</span>
                  <span>{money(k.earned)} earned in all</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="panel">
        <h2>Add a contractor</h2>
        <StateForm action={addContractorAction} submit="Add contractor" busy="Adding…">
          <div className="field">
            <label htmlFor="name">Name</label>
            <input id="name" name="name" required maxLength={60} />
          </div>
          <div className="field">
            <label htmlFor="phone">WhatsApp</label>
            <input id="phone" name="phone" type="tel" inputMode="tel" required />
            <span className="hint">They log in with this number. Next you make them a login link.</span>
          </div>
        </StateForm>
      </section>
    </main>
  )
}
