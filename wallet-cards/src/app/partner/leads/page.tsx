import { LeadFields } from '@/components/LeadFields'
import { LeadList } from '@/components/LeadList'
import { StateForm } from '@/components/StateForm'
import { listLeads } from '@/lib/contractors'
import { requireContractor } from '@/lib/session'
import { addLeadAction, leadStageAction } from '../actions'

export default async function PartnerLeads() {
  const me = await requireContractor()
  const leads = await listLeads({ contractorId: me.contractor_id })

  return (
    <main className="owner-main narrow">
      <h1 className="title">My leads</h1>
      <p className="muted">
        Log a business as soon as you start talking to them. It is yours for 30 days: nobody else can log it, and if they sign
        in that time, they count as your client.
      </p>

      <section className="panel">
        <h2>Log a lead</h2>
        <StateForm action={addLeadAction} submit="Save lead" busy="Saving…">
          <LeadFields />
        </StateForm>
      </section>

      <section className="panel">
        <h2>Your leads <span className="count">{leads.length}</span></h2>
        <LeadList leads={leads} stageAction={leadStageAction} />
      </section>
    </main>
  )
}
