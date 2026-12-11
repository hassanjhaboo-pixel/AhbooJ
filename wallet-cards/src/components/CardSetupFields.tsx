// The card setup form's fields, shared by the owner's page and the operator console.
import type { CardSetup } from '@/lib/cardsetup'
import { ColourFields } from './ColourFields'
import { DETAILS, KIND_LABEL, MESSAGE_KINDS, TEMPLATE_MAX, templateFor } from '@/lib/compose'

type Props = { setup: CardSetup; operator?: boolean }

const v = (x: string | number | null | undefined) => (x === null || x === undefined ? '' : String(x))

export function CardSetupFields({ setup: { business: b, program: p }, operator }: Props) {
  return (
    <>
      <fieldset className="group" id="look">
        <legend>Look</legend>
        <ColourFields name={b.name} bg={b.bg_color} fg={b.fg_color} label={b.label_color} />
        <div className="field">
          <label htmlFor="logo_url">Logo link (optional)</label>
          <input id="logo_url" name="logo_url" type="url" defaultValue={v(b.logo_url)} placeholder="https://…" />
          <span className="hint">A square picture works best. Copy its link from Instagram or Google Drive (shared publicly).</span>
        </div>
      </fieldset>

      <fieldset className="group">
        <legend>Rewards</legend>
        <div className="pair">
          <div className="field">
            <label htmlFor="stamps_needed">Stamps needed</label>
            <input id="stamps_needed" name="stamps_needed" type="number" min={2} max={20} required defaultValue={p.stamps_needed} />
          </div>
          <div className="field">
            <label htmlFor="head_start">Free stamps on joining</label>
            <input id="head_start" name="head_start" type="number" min={0} max={3} defaultValue={p.head_start} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="reward_text">Reward on a full card</label>
          <input id="reward_text" name="reward_text" required maxLength={60} defaultValue={p.reward_text} />
        </div>
        <div className="pair">
          <div className="field">
            <label htmlFor="mid_stamp">Halfway treat at stamp</label>
            <input id="mid_stamp" name="mid_stamp" type="number" min={1} max={19} defaultValue={v(p.mid_stamp)} />
          </div>
          <div className="field">
            <label htmlFor="mid_reward">Halfway treat</label>
            <input id="mid_reward" name="mid_reward" maxLength={60} defaultValue={v(p.mid_reward)} placeholder="25% off nail art" />
          </div>
        </div>
        <div className="pair">
          <div className="field">
            <label htmlFor="referral_bonus">Friend bonus, stamps</label>
            <input id="referral_bonus" name="referral_bonus" type="number" min={0} max={5} defaultValue={p.referral_bonus} />
            <span className="hint">Both people get it on the friend&apos;s first visit.</span>
          </div>
          <div className="field">
            <label htmlFor="surprise_every">Surprise stamp every</label>
            <input id="surprise_every" name="surprise_every" type="number" min={2} max={50} defaultValue={v(p.surprise_every)} placeholder="off" />
            <span className="hint">Visits. Leave empty for none.</span>
          </div>
        </div>
        <p className="hint">Changes show on every customer&apos;s card straight away. Stamps already collected stay.</p>
      </fieldset>

      {(p.levels_on || operator) && (
        <fieldset className="group">
          <legend>Levels</legend>
          {operator && (
            <label className="check">
              <input type="checkbox" name="levels_on" defaultChecked={p.levels_on} />
              <span>Levels on (Plus plan). Silver after the first visit, Gold after one full card, Legacy after two.</span>
            </label>
          )}
          <div className="field">
            <label htmlFor="silver_perk">Silver perk</label>
            <input id="silver_perk" name="silver_perk" maxLength={60} defaultValue={v(p.silver_perk)} placeholder="Free nail art on one finger" />
          </div>
          <div className="field">
            <label htmlFor="gold_perk">Gold perk</label>
            <input id="gold_perk" name="gold_perk" maxLength={60} defaultValue={v(p.gold_perk)} placeholder="First pick of weekend slots" />
          </div>
          <div className="field">
            <label htmlFor="legacy_perk">Legacy perk</label>
            <input id="legacy_perk" name="legacy_perk" maxLength={60} defaultValue={v(p.legacy_perk)} placeholder="10% off every visit" />
          </div>
        </fieldset>
      )}

      <fieldset className="group">
        <legend>Your lists</legend>
        <div className="pair">
          <div className="field">
            <label htmlFor="rebook_days">Due back after, days</label>
            <input id="rebook_days" name="rebook_days" type="number" min={1} max={365} required defaultValue={p.rebook_days} />
          </div>
          <div className="field">
            <label htmlFor="lapsed_days">Gone quiet after, days</label>
            <input id="lapsed_days" name="lapsed_days" type="number" min={2} max={730} required defaultValue={p.lapsed_days} />
          </div>
        </div>
        <p className="hint">Set due back to how often a regular usually comes in. For a gel fill that is about 21 days.</p>
        <div className="field">
          <label htmlFor="signer">Messages signed by</label>
          <input id="signer" name="signer" maxLength={40} defaultValue={p.signer} placeholder="Asha at Glow Nails" />
        </div>
      </fieldset>

      <fieldset className="group" id="messages">
        <legend>WhatsApp messages</legend>
        <p className="hint">
          The send buttons open WhatsApp with these typed in, ready to change before sending.
          Rebook shows for customers who are due back, win-back for those who have gone quiet,
          and aftercare at the counter after a visit.
        </p>
        <p className="hint">
          Rebook and win-back start with two opening lines. Only one is used: the first for customers
          who have had a visit, the second for those who joined but have not come in yet.
        </p>
        {MESSAGE_KINDS.map((kind) => (
          <div className="field" key={kind}>
            <label htmlFor={`msg_${kind}`}>{KIND_LABEL[kind]}</label>
            <textarea id={`msg_${kind}`} name={`msg_${kind}`} rows={8} maxLength={TEMPLATE_MAX} defaultValue={templateFor(p, kind)} />
          </div>
        ))}
        <details>
          <summary className="small strong">Details you can use</summary>
          <ul className="details-list small">
            {Object.entries(DETAILS).map(([name, what]) => <li key={name}><code>{`{${name}}`}</code> {what}</li>)}
          </ul>
          <p className="hint">A line is left out when its detail is missing, for example the booking line when there is no booking link. Empty a box to go back to the standard wording.</p>
        </details>
      </fieldset>

      <fieldset className="group" id="back">
        <legend>Back of the card</legend>
        <div className="field">
          <label htmlFor="whatsapp">WhatsApp</label>
          <input id="whatsapp" name="whatsapp" type="tel" inputMode="tel" defaultValue={v(b.whatsapp)} />
        </div>
        <div className="field">
          <label htmlFor="booking_url">Booking link</label>
          <input id="booking_url" name="booking_url" type="url" defaultValue={v(b.booking_url)} placeholder="https://…" />
          <span className="hint">Any booking page works: Fresha, Booksy, Square, Calendly, Setmore or your own website. Customers get a Book button on their card, and the link goes in your rebook messages. With no link, the button opens WhatsApp to you instead.</span>
        </div>
        <div className="field">
          <label htmlFor="instagram">Instagram</label>
          <input id="instagram" name="instagram" defaultValue={v(b.instagram)} placeholder="glow.nails" />
        </div>
        <div className="field">
          <label htmlFor="address">Address</label>
          <input id="address" name="address" maxLength={120} defaultValue={v(b.address)} />
        </div>
        <div className="field">
          <label htmlFor="hours">Hours</label>
          <input id="hours" name="hours" maxLength={120} defaultValue={v(b.hours)} placeholder="Tue to Sat, 9 to 6" />
        </div>
      </fieldset>
    </>
  )
}
