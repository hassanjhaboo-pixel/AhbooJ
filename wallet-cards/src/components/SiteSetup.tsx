// Setting up the business page and booking. Used by the owner (/owner/site)
// and the operator (/admin/b/[id]/site), each passing its own actions.
import { StateForm, type FormState } from './StateForm'
import { Explain } from '@/components/Explain'
import { PhotoUpload } from './PhotoUpload'
import { PHOTO_MAX, type Site } from '@/lib/site'
import { WEEKDAYS } from '@/lib/booktime'

type Action = (prev: FormState, form: FormData) => Promise<FormState>
export type SiteActions = {
  pageText: Action; addService: Action; updateService: Action; removeService: Action
  hours: Action; rules: Action; addPhoto: Action; removePhoto: Action
}

const LENGTHS = [15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300]
const lengthLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m / 60} hr`)

function ServiceFields({ s }: { s?: Site['services'][number] }) {
  const key = s?.id ?? 'new'
  return (
    <>
      <div className="field">
        <label htmlFor={`name-${key}`}>Service</label>
        <input id={`name-${key}`} name="name" required maxLength={60} defaultValue={s?.name} placeholder="Skin fade" />
      </div>
      <div className="pair">
        <div className="field">
          <label htmlFor={`minutes-${key}`}>Takes</label>
          <select id={`minutes-${key}`} name="minutes" defaultValue={String(s?.minutes ?? 60)}>
            {[...new Set([...LENGTHS, s?.minutes ?? 60])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{lengthLabel(m)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`price-${key}`}>Price (TT$)</label>
          <input id={`price-${key}`} name="price" inputMode="decimal" defaultValue={s?.price ? String(Number(s.price)) : ''} placeholder="150" />
        </div>
      </div>
      <label className="check"><input type="checkbox" name="price_from" value="yes" defaultChecked={s?.price_from} /> Show as “from” this price</label>
    </>
  )
}

// The words on the page. Shared with the operator's client profile.
export function PageTextForm({ b, action }: { b: Site['business']; action: Action }) {
  return (
    <StateForm action={action} submit="Save" busy="Saving…">
      <div className="field">
        <label htmlFor="tagline">One line about you</label>
        <input id="tagline" name="tagline" maxLength={120} defaultValue={b.tagline ?? ''} placeholder="Clean fades and beard work in San Fernando" />
      </div>
      <div className="field">
        <label htmlFor="about">About (optional)</label>
        <textarea id="about" name="about" maxLength={800} rows={4} defaultValue={b.about ?? ''} />
        <span className="hint">Who you are and how you started. A blank line starts a new paragraph.</span>
      </div>
      <div className="field">
        <label htmlFor="specialties">Known for (optional)</label>
        <textarea id="specialties" name="specialties" maxLength={300} rows={3} defaultValue={b.specialties ?? ''} placeholder={'Gel sets\nNail art\nBridal nails'} />
        <span className="hint">Up to 8, one per line.</span>
      </div>
      <div className="field">
        <label htmlFor="why_us">Why clients choose you (optional)</label>
        <textarea id="why_us" name="why_us" maxLength={500} rows={3} defaultValue={b.why_us ?? ''} placeholder="Every set lasts three weeks or we fix it free." />
      </div>
      <div className="field">
        <label htmlFor="directions">How to find you (optional)</label>
        <input id="directions" name="directions" maxLength={300} defaultValue={b.directions ?? ''} placeholder="Upstairs, next to the pharmacy. Parking at the back." />
      </div>
      <div className="pair">
        <div className="field">
          <label htmlFor="tiktok">TikTok name (optional)</label>
          <input id="tiktok" name="tiktok" maxLength={60} defaultValue={b.tiktok ?? ''} placeholder="glow.nails" />
        </div>
        <div className="field">
          <label htmlFor="facebook">Facebook link (optional)</label>
          <input id="facebook" name="facebook" type="url" defaultValue={b.facebook ?? ''} placeholder="https://facebook.com/…" />
        </div>
      </div>
      <div className="field">
        <label htmlFor="review_url">Google review link (optional)</label>
        <input id="review_url" name="review_url" type="url" defaultValue={b.review_url ?? ''} placeholder="https://g.page/r/…/review" />
        <span className="hint">In Google Business Profile: Ask for reviews, copy the link. Thank-you messages will ask for a review.</span>
      </div>
    </StateForm>
  )
}

export function SiteSetup({ site, actions, pageUrl }: { site: Site; actions: SiteActions; pageUrl: string }) {
  const b = site.business
  return (
    <>
      <section className="panel">
        <h2>Your page</h2>
        <Explain>This is the page people land on from Instagram, Google or a friend. Short and specific beats long: what you do, where you are, and how to book.</Explain>
        <p className="muted">Share this link on Instagram, Google and WhatsApp: <a href={pageUrl}>{pageUrl.replace(/^https?:\/\//, '')}</a></p>
        <PageTextForm b={b} action={actions.pageText} />
      </section>

      <section className="panel">
        <h2>Services and prices</h2>
        <Explain>Showing prices up front removes the biggest reason people do not message: not knowing what it costs. Put your most popular service first.</Explain>
        {site.services.length === 0 && <p className="muted">Nothing listed yet. Add what you offer, starting with the most popular.</p>}
        <ul className="list service-edit">
          {site.services.map((s) => (
            <li key={s.id}>
              <StateForm action={actions.updateService} submit="Save" busy="Saving…" secondary>
                <input type="hidden" name="id" value={s.id} />
                <ServiceFields s={s} />
                <label className="check"><input type="checkbox" name="active" value="no" defaultChecked={!s.active} /> Hide it for now</label>
              </StateForm>
              <StateForm action={actions.removeService} submit={`Remove ${s.name}`} busy="Removing…" secondary>
                <input type="hidden" name="id" value={s.id} />
              </StateForm>
            </li>
          ))}
        </ul>
        <h3>Add a service</h3>
        <StateForm action={actions.addService} submit="Add service" busy="Adding…">
          <ServiceFields />
        </StateForm>
      </section>

      <section className="panel">
        <h2>Opening hours</h2>
        <Explain>Booking times come from these hours, so keep them up to date, including days off.</Explain>
        <StateForm action={actions.hours} submit="Save hours" busy="Saving…">
          <div className="hours-edit">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const h = site.hours.find((x) => x.weekday === d)
              return (
                <div key={d} className="hours-row">
                  <label className="check"><input type="checkbox" name={`open_${d}`} value="yes" defaultChecked={!!h} /> {WEEKDAYS[d]}</label>
                  <input type="time" name={`opens_${d}`} aria-label={`${WEEKDAYS[d]} opens`} defaultValue={h?.opens ?? '09:00'} step={900} />
                  <span className="muted small">to</span>
                  <input type="time" name={`closes_${d}`} aria-label={`${WEEKDAYS[d]} closes`} defaultValue={h?.closes ?? '17:00'} step={900} />
                </div>
              )
            })}
          </div>
        </StateForm>
      </section>

      {b.booking_on && (
        <section className="panel">
          <h2>Booking rules</h2>
          <Explain>Ask for a deposit if no-shows hurt you. A small amount paid ahead makes people far more likely to turn up.</Explain>
          <StateForm action={actions.rules} submit="Save rules" busy="Saving…">
            <div className="pair">
              <div className="field">
                <label htmlFor="booking_capacity">Clients at the same time</label>
                <input id="booking_capacity" name="booking_capacity" type="number" min={1} max={20} defaultValue={b.booking_capacity} />
                <span className="hint">Chairs or staff working at once.</span>
              </div>
              <div className="field">
                <label htmlFor="booking_step">Bookings start every</label>
                <select id="booking_step" name="booking_step" defaultValue={String(b.booking_step)}>
                  <option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">hour</option>
                </select>
              </div>
            </div>
            <div className="pair">
              <div className="field">
                <label htmlFor="booking_lead_hours">Notice needed (hours)</label>
                <input id="booking_lead_hours" name="booking_lead_hours" type="number" min={0} max={72} defaultValue={b.booking_lead_hours} />
              </div>
              <div className="field">
                <label htmlFor="booking_days">Book up to (days ahead)</label>
                <input id="booking_days" name="booking_days" type="number" min={1} max={120} defaultValue={b.booking_days} />
              </div>
            </div>
            <label className="check"><input type="checkbox" name="booking_auto" value="yes" defaultChecked={b.booking_auto} /> Confirm bookings straight away (otherwise you approve each one)</label>
            <div className="field">
              <label htmlFor="deposit_note">Deposit or policy note (optional)</label>
              <input id="deposit_note" name="deposit_note" maxLength={300} defaultValue={b.deposit_note ?? ''} placeholder="A TT$50 deposit holds your spot. Cancel 24 hours ahead or it is kept." />
            </div>
            <div className="field">
              <label htmlFor="payment_url">Payment link for deposits (optional)</label>
              <input id="payment_url" name="payment_url" type="url" defaultValue={b.payment_url ?? ''} placeholder="https://…" />
              <span className="hint">Your WiPay or bank payment link. Customers see a Pay button.</span>
            </div>
          </StateForm>
        </section>
      )}

      <section className="panel">
        <h2>Photos</h2>
        <Explain>Real photos of your own work sell better than anything you can write. Use bright, close-up pictures of finished work.</Explain>
        {site.photos.length > 0 && (
          <div className="photo-grid edit">
            {site.photos.map((id) => (
              <figure key={id}>
                <img src={`/photo/${id}`} alt="" />
                <StateForm action={actions.removePhoto} submit="Remove" busy="…" secondary>
                  <input type="hidden" name="id" value={id} />
                </StateForm>
              </figure>
            ))}
          </div>
        )}
        <PhotoUpload action={actions.addPhoto} full={site.photos.length >= PHOTO_MAX} />
      </section>
    </>
  )
}
