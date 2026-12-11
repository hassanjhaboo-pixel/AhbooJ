import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SiteSetup } from '@/components/SiteSetup'
import { siteFor } from '@/lib/site'
import { appUrl, requireOwner } from '@/lib/session'
import {
  addPhotoAction, addServiceAction, bookingRulesAction, hoursAction, pageTextAction,
  removePhotoAction, removeServiceAction, updateServiceAction,
} from '../actions'

export const metadata: Metadata = { title: 'Your website', robots: { index: false } }

export default async function OwnerSitePage() {
  const me = await requireOwner()
  const site = await siteFor(me.business_id)
  if (!site || !site.business.page_on) notFound()
  return (
    <main className="owner-main">
      <section className="hello">
        <h1 className="title">Your website</h1>
        <p className="muted">What customers see when they open your link.{' '}
          <a href={`/p/${site.business.slug}`} target="_blank" rel="noopener noreferrer">Open your page</a>
        </p>
      </section>
      <SiteSetup
        site={site}
        pageUrl={`${appUrl()}/p/${site.business.slug}`}
        actions={{
          pageText: pageTextAction, addService: addServiceAction, updateService: updateServiceAction,
          removeService: removeServiceAction, hours: hoursAction, rules: bookingRulesAction,
          addPhoto: addPhotoAction, removePhoto: removePhotoAction,
        }}
      />
    </main>
  )
}
