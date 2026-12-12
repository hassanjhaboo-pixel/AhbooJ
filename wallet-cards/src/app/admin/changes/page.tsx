import type { Metadata } from 'next'
import Link from 'next/link'
import { requireOperator } from '@/lib/session'
import { db } from '@/lib/db'
import { currentBuild, listVersions, logVersion, noteCurrentVersion, readLog, sweepOutsideChanges } from '@/lib/changelog'
import { RELEASES } from '@/lib/releases'
import { ChangeList, when } from '@/components/ChangeLog'
import { Explain } from '@/components/Explain'
import { LiveRefresh } from '@/components/LiveRefresh'

export const metadata: Metadata = { title: 'Changes', robots: { index: false } }

const AREAS = ['Plan', 'Money', 'Card', 'Perks', 'Messages', 'Counter', 'Page', 'Services', 'Booking', 'Offers', 'Profile', 'Logins']

export default async function ChangesPage({ searchParams }: { searchParams: Promise<{ tab?: string; b?: string; area?: string }> }) {
  await requireOperator()
  const sp = await searchParams
  const tab = sp.tab === 'system' ? 'system' : 'clients'
  const businessId = sp.b && /^[0-9a-f-]{36}$/i.test(sp.b) ? sp.b : null
  const area = sp.area && AREAS.includes(sp.area) ? sp.area : undefined
  await Promise.all([noteCurrentVersion(), sweepOutsideChanges(20, businessId ?? undefined)])

  const href = (p: { tab?: string; b?: string | null; area?: string | null }) => {
    const q = new URLSearchParams()
    const t = p.tab ?? tab
    if (t === 'system') q.set('tab', 'system')
    const b = p.b === undefined ? businessId : p.b
    const a = p.area === undefined ? area : p.area
    if (t !== 'system' && b) q.set('b', b)
    if (t !== 'system' && a) q.set('area', a)
    const s = q.toString()
    return `/admin/changes${s ? `?${s}` : ''}`
  }

  return (
    <main className="owner-main narrow">
      <div>
        <h1 className="title">Changes</h1>
        <p className="muted">Everything that changed, who changed it and when. This page updates by itself.</p>
      </div>
      <nav className="chips" aria-label="Which changes">
        <Link href={href({ tab: 'clients' })} className={`chip${tab === 'clients' ? ' picked' : ''}`} aria-current={tab === 'clients' ? 'page' : undefined}>Client changes</Link>
        <Link href={href({ tab: 'system' })} className={`chip${tab === 'system' ? ' picked' : ''}`} aria-current={tab === 'system' ? 'page' : undefined}>System changes</Link>
      </nav>
      {tab === 'clients' ? <ClientChanges businessId={businessId} area={area} href={href} /> : <SystemChanges />}
    </main>
  )
}

async function ClientChanges({ businessId, area, href }: { businessId: string | null; area?: string; href: (p: { b?: string | null; area?: string | null }) => string }) {
  const [businesses, groups, v] = await Promise.all([
    db()`SELECT id, name FROM businesses ORDER BY name`,
    readLog({ businessId, area, limit: 400 }),
    logVersion(businessId),
  ])
  const chosen = businesses.find((b) => b.id === businessId)
  return (
    <>
      <LiveRefresh url={`/api/admin/changes${businessId ? `?b=${businessId}` : ''}`} version={v} every={8000} />
      <section className="panel">
        <h2>{chosen ? `Changes at ${chosen.name}` : 'Changes at every client'}</h2>
        <Explain>
          Every save by you, the owner or a counter screen is compared with the setup before it, and each difference is written
          here: card, perks, message wording, page, services and prices, booking rules, staff, counters, offers, plan and money.
          A change made straight in the database or by a script shows as &ldquo;Outside the app&rdquo;. Stamps and bookings are not
          setup changes, so they are not listed; their numbers are on each client&apos;s page.
        </Explain>
        <form method="get" action="/admin/changes" className="filter-row">
          <div className="field">
            <label htmlFor="f-b">Client</label>
            <select id="f-b" name="b" defaultValue={businessId ?? ''}>
              <option value="">All clients</option>
              {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-area">Part</label>
            <select id="f-area" name="area" defaultValue={area ?? ''}>
              <option value="">Everything</option>
              {AREAS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <button className="btn secondary">Show</button>
        </form>
        {(businessId || area) && <Link href={href({ b: null, area: null })} className="small">Show everything again</Link>}
        <ChangeList groups={groups} showBusiness={!businessId} empty="No changes yet. They show here as soon as anyone saves." />
      </section>
    </>
  )
}

async function SystemChanges() {
  const [versions, groups, v] = await Promise.all([listVersions(50), readLog({ system: true, limit: 200 }), logVersion(null)])
  const live = currentBuild()
  return (
    <>
      <LiveRefresh url="/api/admin/changes" version={v} every={15000} />
      <section className="panel">
        <h2>Live now</h2>
        {live.sha ? (
          <dl>
            <dt>Version</dt><dd><code>{live.sha.slice(0, 7)}</code></dd>
            {live.message && <><dt>What it was</dt><dd>{live.message.split('\n')[0]}</dd></>}
            {live.builtAt && <><dt>Built</dt><dd>{when(live.builtAt)}</dd></>}
          </dl>
        ) : (
          <p className="muted">This copy is running on a computer, not on Vercel, so it has no version number.</p>
        )}
        <Explain>
          Each push to the app&apos;s branch builds a new version on Vercel and puts it live. The console notes each new version the
          first time it opens on it, so the list below fills in by itself.
        </Explain>
      </section>

      <section className="panel">
        <h2>What changed in the app</h2>
        <Explain>Written in plain words with each release. The database file is the one that had to be run before that release went live.</Explain>
        <ol className="change-list">
          {RELEASES.map((r) => (
            <li key={r.date + r.title} className="change">
              <p className="change-head"><span className="strong">{r.title}</span><span className="muted small"> {new Date(r.date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</span></p>
              <ul className="change-rows plain">
                {r.changes.map((c) => <li key={c}>{c}</li>)}
                {r.database && <li className="muted small">Database: <code>{r.database}</code></li>}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <section className="panel">
        <h2>Versions that went live <span className="count">{versions.length}</span></h2>
        {versions.length === 0 ? (
          <p className="muted">None noted yet. The live version is added the first time this page opens on Vercel.</p>
        ) : (
          <ul className="list compact">
            {versions.map((x) => (
              <li key={x.sha} className="list-item">
                <span className="person-main">
                  <span className="strong">{(x.message ?? 'No description').split('\n')[0]}</span>
                  <span className="muted small"><code>{x.sha.slice(0, 7)}</code> · built {when(x.built_at ?? x.first_seen_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Your changes to the system</h2>
        <Explain>Things you did that are not about one client&apos;s setup: adding clients and contractors, payouts, switching contractors on or off, logging devices out.</Explain>
        <ChangeList groups={groups} empty="Nothing yet. Adding a client or a contractor shows up here." />
      </section>
    </>
  )
}
