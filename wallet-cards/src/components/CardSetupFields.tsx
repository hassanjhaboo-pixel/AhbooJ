// The card setup form's fields, shared by the owner's page and the operator console.
import type { CardSetup } from '@/lib/cardsetup'
import { ColourFields } from './ColourFields'
import { Explain } from './Explain'
import { DETAILS, KIND_LABEL, MESSAGE_KINDS, TEMPLATE_MAX, templateFor } from '@/lib/compose'

type Props = { setup: CardSetup; operator?: boolean }

const v = (x: string | number | null | undefined) => (x === null || x === undefined ? '' : String(x))

export function CardSetupFields({ setup: { business: b, program: p }, operator }: Props) {
  return (
    <>
      <fieldset className="group" id="look">
        <legend>Look</legend>
        <Explain>Your card sits in their phone next to big brands. Your own colours and logo make it look like a real part of your shop, which is what makes people keep it and show it. Pick colours with strong contrast so the stamps are easy to read in sunlight.</Explain>
        <ColourFields name={b.name} bg={b.bg_color} fg={b.fg_color} label={b.label_color} />
        <div className="field">
          <label htmlFor="logo_url">Or a link to a logo online (optional)</label>
          <input id="logo_url" name="logo_url" type="url" defaultValue={v(b.logo_url)} placeholder="https://…" />
          <span className="hint">Only used when no logo is uploaded above. It must start with https://</span>
        </div>
      </fieldset>

      <fieldset className="group">
        <legend>Rewards</legend>
        <Explain>
          <p>People speed up as they get close to a reward. In a well-known coffee shop study, customers came back faster with each stamp as the free coffee got nearer. So keep the card short enough that the reward feels reachable: 6 to 10 visits for most shops.</p>
          <p>Free stamps on joining work because a card that is already started feels worth finishing. In a car wash study, a card that came with 2 stamps already on it was finished almost twice as often as a blank one, even though both needed the same number of washes.</p>
          <p>The halfway treat gives a win in the middle, where people usually lose interest.</p>
        </Explain>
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

      <fieldset className="group" id="perks">
        <legend>Extra perks</legend>
        <Explain>
          <p>Each of these is off until you fill it in. Turn on the ones that suit how your customers behave. Customers see each one on their card, and staff see it at the counter, so nothing has to be remembered.</p>
          <p>Every perk has a real reason and a real date behind it. No fake countdowns or made-up limits: they break trust, and in many countries they break the law.</p>
        </Explain>
        <div className="field">
          <label htmlFor="birthday_treat">Birthday treat</label>
          <input id="birthday_treat" name="birthday_treat" maxLength={60} defaultValue={v(p.birthday_treat)} placeholder="Free nail art" />
          <span className="hint">Just the treat, e.g. &quot;Free nail art&quot;: the card adds &quot;in your birthday month&quot;. Usable once, any day of their birthday month. Customers add their birthday when they join, on their card, or staff add it at the counter. A birthday is a personal moment, so a gift then feels like care, not marketing.</span>
        </div>
        <div className="pair">
          <div className="field">
            <label htmlFor="streak_days">Streak stamp if back within</label>
            <input id="streak_days" name="streak_days" type="number" min={3} max={90} defaultValue={v(p.streak_days)} placeholder="off" />
            <span className="hint">Days. Coming back by the date on their card earns a bonus stamp. A clear, real deadline helps people act instead of putting it off.</span>
          </div>
          <div className="field">
            <label htmlFor="comeback_bonus">Welcome-back bonus, stamps</label>
            <input id="comeback_bonus" name="comeback_bonus" type="number" min={0} max={3} defaultValue={p.comeback_bonus ?? 0} />
            <span className="hint">Given when someone returns after going quiet. It turns your win-back message into a real reason to come.</span>
          </div>
        </div>
        <div className="field">
          <label htmlFor="second_bonus">Second-visit bonus, stamps</label>
          <input id="second_bonus" name="second_bonus" type="number" min={0} max={2} defaultValue={p.second_bonus ?? 0} />
          <span className="hint">The second visit is when a try-out becomes a regular. A bonus on it, plus the second-visit message, gives them a reason to come back.</span>
        </div>
        <div className="field">
          <label htmlFor="partner_perk">Partner perk</label>
          <input id="partner_perk" name="partner_perk" maxLength={100} defaultValue={v(p.partner_perk)} placeholder="10% off at Lime Cafe next door with this card" />
          <span className="hint">A discount at a shop you have agreed it with. It makes your card worth more without costing you anything, and the partner sends people your way too.</span>
        </div>
        <label className="check">
          <input type="checkbox" name="packages_on" defaultChecked={!!p.packages_on} />
          <span>Prepaid packages at the counter, e.g. 6 gel fills paid up front. Sessions left show on the card. People who have paid ahead come back to use what they paid for.</span>
        </label>
        <label className="check">
          <input type="checkbox" name="credit_on" defaultChecked={!!p.credit_on} />
          <span>Store credit at the counter, e.g. a gift top-up or a refund as credit. The balance shows on the card, which is a quiet reminder to come back and spend it.</span>
        </label>
      </fieldset>

      {(p.levels_on || operator) && (
        <fieldset className="group">
          <legend>Levels</legend>
          <Explain>People value status they have earned, and a named level like Gold is enough to feel it. Research on loyalty tiers found that having a level below you makes your own level feel more special, which is why everyone starts as a Member and moves up.</Explain>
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
        <Explain>These two numbers decide who shows up on your Due back and Gone quiet lists. Keeping a customer you already have costs far less than finding a new one, so these lists are where most of your extra visits come from.</Explain>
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
        <Explain>Messages that use their name, their usual and a real person&apos;s sign-off read like a note from you, not an advert. Keep each one short, give one clear next step (reply or book), and only send to people who said yes.</Explain>
        <p className="hint">
          The send buttons open WhatsApp with these typed in, ready to change before sending.
          Rebook shows for customers who are due back, win-back for those who have gone quiet,
          aftercare at the counter after a visit, birthday in their birthday month, card anniversary
          around the day they joined, and second visit after their first.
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
        <Explain>Everything a customer needs to come back: how to reach you, where you are, when you are open, and a one-tap way to book. Every extra step between wanting to come and booking loses people.</Explain>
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
