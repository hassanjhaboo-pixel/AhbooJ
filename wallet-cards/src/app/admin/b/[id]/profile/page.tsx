import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageTextForm } from '@/components/SiteSetup'
import { PhotoUpload } from '@/components/PhotoUpload'
import { StateForm } from '@/components/StateForm'
import { siteFor } from '@/lib/site'
import { ASSET_MAX, getProfile, listAssets, PROFILE_LIMITS } from '@/lib/profile'
import { shortDate } from '@/lib/billing'
import { appUrl, requireOperator } from '@/lib/session'
import {
  addAssetAction, assetToLogoAction, assetToPhotoAction, pageTextAdminAction, removeAssetAction, saveProfileAction,
} from '../../../actions'

export const metadata: Metadata = { title: 'Client profile', robots: { index: false } }

const NOTES: { key: keyof typeof PROFILE_LIMITS; label: string; hint: string; rows: number }[] = [
  { key: 'audience', label: 'Who their clients are', hint: 'Age, area, what they come for, how they found the shop.', rows: 3 },
  { key: 'voice', label: 'How they talk', hint: 'Words they use and avoid. Friendly, luxury, playful, straight to the point?', rows: 3 },
  { key: 'fonts', label: 'Fonts and style', hint: 'Fonts in their logo or posters, styles they like or hate.', rows: 2 },
  { key: 'goals', label: 'What they want', hint: 'More weekday clients, fewer no-shows, launch a new service…', rows: 3 },
  { key: 'notes', label: 'Anything else', hint: 'Deals agreed, who to talk to, things to remember.', rows: 5 },
]
const kb = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.round(n / 1000)} KB`)

export default async function ClientProfilePage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperator()
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const [site, profile, assets] = await Promise.all([siteFor(id), getProfile(id), listAssets(id)])
  if (!site) notFound()
  const b = site.business

  return (
    <main className="owner-main narrow">
      <Link href={`/admin/b/${b.id}`} className="back">{b.name}</Link>
      <h1 className="title">Client profile</h1>
      <p className="muted">
        Everything about {b.name} in one place. The first part builds their page; the rest is only for you.
      </p>

      <section className="panel">
        <h2>On their page</h2>
        <p className="muted small">
          {b.page_on
            ? <>These show on <a href={`/p/${b.slug}`} target="_blank" rel="noopener noreferrer">{`${appUrl().replace(/^https?:\/\//, '')}/p/${b.slug}`}</a> as soon as you save.</>
            : <>Their page is switched off. Fill this in now and it shows once the page is on (client page, Website and booking).</>}
          {' '}Address, Instagram, WhatsApp and colours are in the <Link href={`/admin/b/${b.id}/card`}>card setup</Link>; services, hours and photos in <Link href={`/admin/b/${b.id}/site`}>their page setup</Link>.
        </p>
        <PageTextForm b={b} action={pageTextAdminAction.bind(null, id)} />
      </section>

      <section className="panel">
        <h2>Your notes</h2>
        <p className="muted small">Only you see these. Use them when you make their posters, posts and messages.</p>
        <StateForm action={saveProfileAction.bind(null, id)} submit="Save notes" busy="Saving…">
          {NOTES.map((n) => (
            <div className="field" key={n.key}>
              <label htmlFor={`p-${n.key}`}>{n.label}</label>
              <textarea id={`p-${n.key}`} name={n.key} rows={n.rows} maxLength={PROFILE_LIMITS[n.key]} defaultValue={profile[n.key] ?? ''} />
              <span className="hint">{n.hint}</span>
            </div>
          ))}
        </StateForm>
      </section>

      <section className="panel">
        <div className="row-between">
          <h2>Brand kit</h2>
          <span className="muted small">{assets.length} of {ASSET_MAX}</span>
        </div>
        <p className="muted small">
          Logos, photos and artwork, kept for you. Nothing here is public until you make it the card logo or add it to their page.
        </p>
        {assets.length > 0 && (
          <ul className="asset-grid">
            {assets.map((a) => (
              <li key={a.id}>
                <a href={`/admin/asset/${a.id}`} target="_blank" rel="noopener noreferrer" className="asset-thumb">
                  <img src={`/admin/asset/${a.id}`} alt={a.label} loading="lazy" />
                </a>
                <div className="asset-meta">
                  <span className="strong">{a.label}</span>
                  <span className="muted small">{a.width} × {a.height} · {kb(a.size)} · {shortDate(a.created_at)}</span>
                </div>
                <div className="asset-actions">
                  <StateForm action={assetToLogoAction.bind(null, id)} submit="Use as card logo" busy="Setting…" secondary>
                    <input type="hidden" name="id" value={a.id} />
                  </StateForm>
                  <StateForm action={assetToPhotoAction.bind(null, id)} submit="Add to page photos" busy="Adding…" secondary>
                    <input type="hidden" name="id" value={a.id} />
                  </StateForm>
                  <a className="btn small-btn secondary" href={`/admin/asset/${a.id}?download`}>Download</a>
                  <StateForm action={removeAssetAction.bind(null, id)} submit="Remove" busy="Removing…" secondary>
                    <input type="hidden" name="id" value={a.id} />
                  </StateForm>
                </div>
              </li>
            ))}
          </ul>
        )}
        <PhotoUpload
          action={addAssetAction.bind(null, id)} full={assets.length >= ASSET_MAX} inputId="asset-file"
          label="Add to the brand kit" maxSide={2400} keepPng
          hint="PNG, JPG or WebP. PNG logos keep their see-through background. For SVG or AI files, export a PNG first."
          fullText={`The brand kit holds ${ASSET_MAX} pictures. Remove one to add another.`}
        />
      </section>
    </main>
  )
}
