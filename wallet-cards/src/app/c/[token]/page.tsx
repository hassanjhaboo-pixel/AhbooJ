import { logoSrc } from '@/lib/logos'
import type { Metadata } from 'next'
import { bookingLinkFor } from '@/lib/site'
import { notFound } from 'next/navigation'
import QRCode from 'qrcode'
import { cardVersion, getCard } from '@/lib/cards'
import { StampRow } from '@/components/StampRow'
import { LiveRefresh } from '@/components/LiveRefresh'
import { walletOn } from '@/lib/gwallet'
import { levelOf, levelPerk, midReady, nextLine, rewardReady, stampBoxes } from '@/lib/ladder'
import { perkLines } from '@/lib/cardperks'
import { StateForm } from '@/components/StateForm'
import { birthdayOnCardAction } from './actions'

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ wallet?: string }> }

export const metadata: Metadata = {
  title: 'Your card',
  robots: { index: false, follow: false },
}


const appUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')

export default async function CardPage({ params, searchParams }: Props) {
  const { token } = await params
  const walletTrouble = (await searchParams).wallet
  const [card, version] = await Promise.all([getCard(token), cardVersion(token)])
  if (!card) notFound()
  const { business, program, customer, state } = card
  const perks = await perkLines(card)
  const hot = perks.filter((x) => x.hot)
  const calm = perks.filter((x) => !x.hot)

  const level = levelOf(program, state)
  const perk = levelPerk(program, level)
  const boxes = stampBoxes(program, state)
  const ready = rewardReady(program, state)
  const halfway = midReady(program, state)

  // The QR holds only the short scan code, not the card link: a photo of the
  // QR lets staff stamp the card, but does not open it for anyone else.
  const qrSvg = await QRCode.toString(customer.scan_code, {
    type: 'svg',
    margin: 0,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' },
  })

  const joinLink = `${appUrl()}/j/${business.slug}?ref=${customer.referral_code}`
  const shareText = `I get rewards at ${business.name} with this card. Join here and we both get a bonus: ${joinLink}`
  const shareHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`
  const businessWa = business.whatsapp ? `https://wa.me/${business.whatsapp.replace(/\D/g, '')}` : null
  const booking = bookingLinkFor(business, appUrl())
  const logo = logoSrc(business)
  const firstName = customer.name.split(' ')[0]
  // Up to 6 stamps sit on one row; more split over two even rows (7 at most per row).
  const n = program.stamps_needed
  const cols = n <= 6 ? n : Math.min(7, Math.ceil(n / 2))

  return (
    <main className="page">
      <LiveRefresh url={`/api/card/${token}`} version={version ?? ''} />
      <section
        className="card"
        aria-label={`${business.name} loyalty card`}
        style={{
          ['--card-bg' as string]: business.bg_color,
          ['--card-fg' as string]: business.fg_color,
          ['--card-label' as string]: business.label_color,
        }}
      >
        <div className="card-head">
          {logo && <img className="card-logo" src={logo} alt="" />}
          <span className="card-business">{business.name}</span>
        </div>

        <div className="card-row">
          <div>
            <div className="card-label">Name</div>
            <div className="card-value">{customer.name}</div>
          </div>
          {level && (
            <div style={{ textAlign: 'right' }}>
              <div className="card-label">Level</div>
              <div className="card-value">{level}</div>
            </div>
          )}
        </div>

        <div>
          <div className="card-label" style={{ marginBottom: 'var(--s2)' }}>
            Stamps {Math.min(state.stamps, program.stamps_needed)} of {program.stamps_needed}
          </div>
          <StampRow boxes={boxes} cols={cols} visits={state.visits} storageKey={customer.scan_code} />
        </div>

        <p className="next" aria-live="polite">{nextLine(program, state)}</p>
        {perk && <p className="perk">{level} perk: {perk}</p>}

        <div className="qr">
          <div dangerouslySetInnerHTML={{ __html: qrSvg }} role="img" aria-label="Your scan code" />
          <span className="qr-code">{customer.scan_code}</span>
        </div>
      </section>

      {(ready || halfway) && (
        <p className="muted">Show this screen at the counter and they will mark it as used.</p>
      )}

      {hot.map((x) => (
        <section key={x.id} className="panel perk-now">
          <h2>{x.header}</h2>
          <p>{x.body}</p>
        </section>
      ))}

      {booking ? (
        <a className="btn book" href={booking} target="_blank" rel="noopener noreferrer"
           style={{ ['--btn-bg' as string]: business.bg_color, ['--btn-fg' as string]: business.fg_color }}>
          Book your next visit
        </a>
      ) : businessWa ? (
        <a className="btn book" href={`${businessWa}?text=${encodeURIComponent(`Hi ${business.name}, I'd like to book a visit.`)}`}
           style={{ ['--btn-bg' as string]: business.bg_color, ['--btn-fg' as string]: business.fg_color }}>
          Message {business.name} to book
        </a>
      ) : null}

      {(calm.length > 0 || (program.birthday_treat && !customer.birthday_md)) && (
        <section className="panel">
          <h2>Your perks</h2>
          {calm.length > 0 && (
            <dl>
              {calm.map((x) => (<div key={x.id}><dt>{x.header}</dt><dd>{x.body}</dd></div>))}
            </dl>
          )}
          {program.birthday_treat && !customer.birthday_md && (
            <StateForm action={birthdayOnCardAction.bind(null, token)} submit="Save my birthday" busy="Saving…" secondary>
              <fieldset className="field">
                <legend className="small strong">Your birthday, for the treat. No year needed.</legend>
                <div className="pair">
                  <select name="birthday_month" aria-label="Birthday month" defaultValue="">
                    <option value="">Month</option>
                    {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                  <select name="birthday_day" aria-label="Birthday day" defaultValue="">
                    <option value="">Day</option>
                    {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                  </select>
                </div>
              </fieldset>
            </StateForm>
          )}
        </section>
      )}

      <section className="panel">
        <h2>Bring a friend</h2>
        <p className="muted">
          {program.referral_bonus > 0
            ? `When a friend joins with your link and comes in, you both get ${program.referral_bonus} bonus stamp${program.referral_bonus === 1 ? '' : 's'}.`
            : 'Send your friends the card so they can collect stamps too.'}
        </p>
        <a className="btn" href={shareHref} target="_blank" rel="noopener noreferrer">
          Share on WhatsApp
        </a>
      </section>

      <section className="panel">
        <h2>Keep this card handy</h2>
        {walletOn() && (
          <>
            {/* Google's own button file, as their brand rules require. Trinidad and Tobago has no
                local version, so Google's rule is to use the English one. */}
            <a className="wallet-btn" href={`/api/wallet/google/${encodeURIComponent(token)}`} rel="nofollow">
              <img src="/google-wallet/enUS_add_to_google_wallet_wallet-button.svg" alt="Add to Google Wallet" width={283} height={50} />
            </a>
            {walletTrouble && (
              <p className="error" role="alert">
                {walletTrouble === 'busy' ? 'Too many tries from this connection. Try again in an hour.' : 'Google Wallet did not answer. Try again in a minute.'}
              </p>
            )}
            <p className="muted small">Your stamps update in Google Wallet on their own.</p>
          </>
        )}
        <p className="muted">
          On iPhone, tap Share then Add to Home Screen. On Android, tap the menu then Add to Home screen.
        </p>
      </section>

      <section className="panel">
        <h2>{business.name}</h2>
        <dl>
          {business.address && (<><dt>Address</dt><dd>{business.address}</dd></>)}
          {business.hours && (<><dt>Hours</dt><dd>{business.hours}</dd></>)}
          {businessWa && (<><dt>WhatsApp</dt><dd><a href={businessWa}>Message {business.name}</a></dd></>)}
          {booking && (<><dt>Bookings</dt><dd><a href={booking}>Book a visit</a></dd></>)}
          {business.instagram && (
            <><dt>Instagram</dt><dd><a href={`https://instagram.com/${business.instagram.replace(/^@/, '')}`}>@{business.instagram.replace(/^@/, '')}</a></dd></>
          )}
        </dl>
        <p className="muted small">
          Thanks for coming in, {firstName}. From {program.signer}.
        </p>
      </section>
    </main>
  )
}
