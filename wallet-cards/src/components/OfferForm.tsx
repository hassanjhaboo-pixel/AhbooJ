// The offer form, shared by the owner (goes live) and the operator (a suggestion
// the owner approves). An idea from the list fills it in; everything can change.
import Link from 'next/link'
import { StateForm, type FormState } from './StateForm'
import { Explain } from './Explain'
import { OFFER_TEMPLATE } from '@/lib/compose'
import { addDays, AUDIENCE_LABEL, OFFER_IDEAS, todayTT, type OfferIdea } from '@/lib/perks'

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>
  idea: OfferIdea | null
  ideaHref: (key: string) => string   // where an idea chip links to
  operator?: boolean
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function OfferForm({ action, idea, ideaHref, operator }: Props) {
  const t = todayTT()
  return (
    <>
      <div className="field">
        <span className="small strong">Start from an idea</span>
        <div className="chips">
          {OFFER_IDEAS.map((i) => (
            <Link key={i.key} href={ideaHref(i.key)} className={`chip${idea?.key === i.key ? ' picked' : ''}`} scroll={false}>{i.title}</Link>
          ))}
        </div>
        {idea && <p className="hint">Why it works: {idea.why}</p>}
      </div>
      <StateForm key={idea?.key ?? 'blank'} action={action} submit={operator ? 'Send to the owner for approval' : 'Start this offer'} busy="Saving…">
        <div className="field">
          <label htmlFor="o-title">Name</label>
          <input id="o-title" name="title" required maxLength={60} defaultValue={idea?.title ?? ''} placeholder="Double stamp Tuesdays" />
        </div>
        <div className="field">
          <label htmlFor="o-details">What it is (optional)</label>
          <input id="o-details" name="details" maxLength={200} defaultValue={idea?.details ?? ''} />
        </div>
        <div className="pair">
          <div className="field">
            <label htmlFor="o-bonus">Extra stamps per visit</label>
            <select id="o-bonus" name="bonus_stamps" defaultValue={String(idea?.bonus ?? 1)}>
              <option value="0">None</option>
              <option value="1">1 extra</option>
              <option value="2">2 extra</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="o-treat">One-time treat (optional)</label>
            <input id="o-treat" name="treat" maxLength={60} defaultValue={idea?.treat ?? ''} placeholder="Free paraffin dip" />
          </div>
        </div>
        <fieldset className="field">
          <legend className="small strong">Which days</legend>
          <div className="chips">
            {DAYS.map((d, i) => (
              <label key={d} className="chip check-chip">
                <input type="checkbox" name="weekdays" value={i} defaultChecked={idea?.weekdays ? idea.weekdays.includes(String(i)) : false} />
                <span>{d}</span>
              </label>
            ))}
          </div>
          <span className="hint">Leave all unticked for every day you are open.</span>
        </fieldset>
        <div className="pair">
          <div className="field">
            <label htmlFor="o-start">Starts</label>
            <input id="o-start" name="starts_on" type="date" required min={t.iso} defaultValue={t.iso} />
          </div>
          <div className="field">
            <label htmlFor="o-end">Ends</label>
            <input id="o-end" name="ends_on" type="date" required min={t.iso} defaultValue={addDays(t.iso, (idea?.days ?? 14) - 1)} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="o-aud">Who to message</label>
          <select id="o-aud" name="audience" defaultValue={idea?.audience ?? 'all'}>
            {Object.entries(AUDIENCE_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <span className="hint">This decides who gets the WhatsApp message. Anyone who comes in while it runs gets the offer.</span>
        </div>
        <details>
          <summary className="small strong">Change the message (optional)</summary>
          <div className="field">
            <label htmlFor="o-msg">Message</label>
            <textarea id="o-msg" name="message" rows={8} maxLength={700} placeholder={OFFER_TEMPLATE} />
            <span className="hint">Empty uses the standard wording shown. A line with a missing detail is left out.</span>
          </div>
        </details>
        {operator && (
          <div className="field">
            <label htmlFor="o-note">Why you suggest it (the owner sees this)</label>
            <input id="o-note" name="note" maxLength={300} placeholder="22 customers have gone quiet. This usually wakes a few up." />
          </div>
        )}
        <Explain label="Making it work">
          <p>One clear offer at a time works better than several. People put off things that have no end date, so a short window with a real end date gets more of them to act.</p>
          <p>Extra stamps move people closer to their reward, which is why they work best when customers are already part-way through a card.</p>
        </Explain>
      </StateForm>
    </>
  )
}
