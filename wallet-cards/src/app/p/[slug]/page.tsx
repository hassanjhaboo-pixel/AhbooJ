// A business's own one-page website: what they do, prices, photos, hours,
// where they are, and buttons to book, message them or get their loyalty card.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { logoSrc } from '@/lib/logos'
import { bookingLinkFor, publicSite, type Site } from '@/lib/site'
import { hhmmLabel, localYmd, toMinutes, weekdayOf, WEEKDAYS } from '@/lib/booktime'
import { money } from '@/lib/commission'
import { appUrl } from '@/lib/session'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await publicSite((await params).slug)
  if (!site) return { title: 'Page not found', robots: { index: false } }
  const b = site.business
  const description = b.tagline ?? b.about?.slice(0, 155) ?? `${b.name}: services, prices, hours and booking.`
  const logo = logoSrc(b)
  const image = logo ? (logo.startsWith('/') ? appUrl() + logo : logo) : undefined
  return {
    title: b.name,
    description,
    alternates: { canonical: `${appUrl()}/p/${b.slug}` },
    // What WhatsApp, Instagram and Facebook show when the link is shared.
    openGraph: { title: b.name, description, url: `${appUrl()}/p/${b.slug}`, type: 'website', ...(image ? { images: [{ url: image }] } : {}) },
  }
}

const socials = (b: Site['business']) => [
  ...(b.instagram ? [`https://www.instagram.com/${b.instagram}`] : []),
  ...(b.tiktok ? [`https://www.tiktok.com/@${b.tiktok}`] : []),
  ...(b.facebook ? [b.facebook] : []),
]

const SCHEMA_TYPE: Record<string, string> = { beauty: 'BeautySalon', food: 'FoodEstablishment', fitness: 'HealthClub', pets: 'PetStore', cars: 'AutoRepair', other: 'LocalBusiness' }

// Structured data so Google can read the hours, address and services.
function schema(site: Site): string {
  const b = site.business
  const logo = logoSrc(b)
  const data = {
    '@context': 'https://schema.org',
    '@type': SCHEMA_TYPE[b.kind] ?? 'LocalBusiness',
    name: b.name,
    url: `${appUrl()}/p/${b.slug}`,
    ...(b.tagline ? { description: b.tagline } : {}),
    ...(logo ? { image: logo.startsWith('/') ? appUrl() + logo : logo } : {}),
    ...(b.whatsapp ? { telephone: `+${b.whatsapp}` } : {}),
    ...(b.address ? { address: b.address } : {}),
    ...(socials(b).length ? { sameAs: socials(b) } : {}),
    openingHoursSpecification: site.hours.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: WEEKDAYS[h.weekday], opens: h.opens, closes: h.closes })),
  }
  // "<" escaped so text typed by the owner can never close the script tag.
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

const duration = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} hr` : `${Math.floor(m / 60)} hr ${m % 60} min`)

export default async function BusinessPage({ params }: Props) {
  const site = await publicSite((await params).slug)
  if (!site) notFound()
  const b = site.business
  const logo = logoSrc(b)
  const book = bookingLinkFor(b, appUrl())
  const today = weekdayOf(localYmd(new Date()))
  const map = b.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}` : null

  return (
    <div className="site" style={{ ['--card-bg' as string]: b.bg_color, ['--card-fg' as string]: b.fg_color, ['--card-label' as string]: b.label_color }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema(site) }} />
      <header className="site-head">
        <div className="site-head-inner">
          {logo ? <img src={logo} alt="" className="site-logo" /> : <span className="site-logo letter" aria-hidden="true">{b.name.trim()[0]?.toUpperCase()}</span>}
          <h1 className="site-name">{b.name}</h1>
          {b.tagline && <p className="site-tagline">{b.tagline}</p>}
          <div className="site-actions">
            {book && <a className="site-btn" href={book}>Book a time</a>}
            {b.whatsapp && <a className="site-btn ghost" href={`https://wa.me/${b.whatsapp}`}>Message on WhatsApp</a>}
          </div>
        </div>
      </header>

      <main className="site-main">
        {b.about && (
          <section className="site-section">
            <h2>About</h2>
            {b.about.split(/\n\n/).map((para, i) => <p key={i}>{para}</p>)}
          </section>
        )}

        {b.specialties && (
          <section className="site-section">
            <h2>Known for</h2>
            <ul className="known-for">
              {b.specialties.split('\n').map((x) => <li key={x}>{x}</li>)}
            </ul>
          </section>
        )}

        {b.why_us && (
          <section className="site-section">
            <h2>Why clients choose us</h2>
            {b.why_us.split(/\n\n/).map((para, i) => <p key={i}>{para}</p>)}
          </section>
        )}

        {site.services.length > 0 && (
          <section className="site-section">
            <h2>Services</h2>
            <ul className="price-list">
              {site.services.map((s) => (
                <li key={s.id}>
                  <span className="price-name">{s.name}<span className="price-time">{duration(s.minutes)}</span></span>
                  {s.price !== null && <span className="price-amount">{s.price_from ? 'from ' : ''}{money(Number(s.price))}</span>}
                </li>
              ))}
            </ul>
            {book && <a className="btn" href={book}>Book a time</a>}
          </section>
        )}

        {site.photos.length > 0 && (
          <section className="site-section">
            <h2>Our work</h2>
            <div className="photo-grid">
              {site.photos.map((id) => <img key={id} src={`/photo/${id}`} alt={`Work by ${b.name}`} loading="lazy" />)}
            </div>
          </section>
        )}

        <section className="site-section">
          <h2>Loyalty card</h2>
          <p>Collect stamps on your phone every visit and earn rewards. No app to download.</p>
          <a className="btn secondary" href={`/j/${b.slug}`}>Get the {b.name} card</a>
        </section>

        {(site.hours.length > 0 || b.hours) && (
          <section className="site-section">
            <h2>Hours</h2>
            {site.hours.length > 0 ? (
              <table className="hours">
                <tbody>
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                    const h = site.hours.find((x) => x.weekday === d)
                    return (
                      <tr key={d} className={d === today ? 'today' : undefined}>
                        <th scope="row">{WEEKDAYS[d]}{d === today ? ' (today)' : ''}</th>
                        <td>{h ? `${hhmmLabel(toMinutes(h.opens)!)} to ${hhmmLabel(toMinutes(h.closes)!)}` : 'Closed'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : <p>{b.hours}</p>}
          </section>
        )}

        {(b.address || b.directions || b.instagram || b.tiktok || b.facebook || b.review_url) && (
          <section className="site-section">
            <h2>Find us</h2>
            {b.address && <p>{b.address}</p>}
            {b.directions && <p className="muted">{b.directions}</p>}
            <div className="site-links">
              {map && <a href={map}>Open in Google Maps</a>}
              {b.instagram && <a href={`https://www.instagram.com/${b.instagram}`}>Instagram @{b.instagram}</a>}
              {b.tiktok && <a href={`https://www.tiktok.com/@${b.tiktok}`}>TikTok @{b.tiktok}</a>}
              {b.facebook && <a href={b.facebook}>Facebook</a>}
              {b.review_url && <a href={b.review_url}>Leave us a review</a>}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
