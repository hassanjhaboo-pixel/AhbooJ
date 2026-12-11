import type { Metadata } from 'next'
import { LeadList } from '@/components/LeadList'
import { LeadFields } from '@/components/LeadFields'
import { StateForm } from '@/components/StateForm'
import { listContractors, listLeads } from '@/lib/contractors'
import { requireOperator } from '@/lib/session'
import { addLeadAdminAction, extendLeadAction, leadStageAdminAction, releaseLeadAction } from '../actions'

export const metadata: Metadata = { title: 'Leads', robots: { index: false } }

export default async function LeadsPage() {
  await requireOperator()
  const [leads, contractors] = await Promise.all([listLeads({ all: true }), listContractors()])
  const held = leads.filter((l) => l.held)
  const rest = leads.filter((l) => !l.held)

  return (
    <main className="owner-main narrow">
      <h1 className="title">Leads</h1>
      <p className="muted">
        A lead is held for whoever logs it first, for 30 days, matched by WhatsApp number or Instagram. When you add a client whose
        owner&apos;s number matches a held lead, that contractor gets the credit. Only you can hold a lead longer.
      </p>

      <section className="panel">
        <h2>Log a lead</h2>
        <StateForm action={addLeadAdminAction} submit="Save lead" busy="Saving…">
          <div className="field">
            <label htmlFor="contractor">Whose lead</label>
            <select id="contractor" name="contractor" defaultValue="">
              <option value="">Mine</option>
              {contractors.filter((k) => k.active).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </div>
          <LeadFields />
        </StateForm>
      </section>

      <section className="panel">
        <h2>Held now <span className="count">{held.length}</span></h2>
        <LeadList leads={held} stageAction={leadStageAdminAction} extendAction={extendLeadAction} releaseAction={releaseLeadAction} showOwner />
      </section>

      {rest.length > 0 && (
        <section className="panel">
          <h2>Signed, lost or no longer held</h2>
          <LeadList leads={rest} stageAction={leadStageAdminAction} extendAction={extendLeadAction} releaseAction={releaseLeadAction} showOwner />
        </section>
      )}
    </main>
  )
}
