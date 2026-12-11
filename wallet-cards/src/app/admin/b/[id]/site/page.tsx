import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SiteSetup } from '@/components/SiteSetup'
import { siteFor } from '@/lib/site'
import { appUrl, requireOperator } from '@/lib/session'
import {
  addPhotoAdminAction, addServiceAdminAction, bookingRulesAdminAction, hoursAdminAction, pageTextAdminAction,
  removePhotoAdminAction, removeServiceAdminAction, updateServiceAdminAction,
} from '../../../actions'

export const metadata: Metadata = { title: 'Client page', robots: { index: false } }

export default async function AdminSitePage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperator()
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const site = await siteFor(id)
  if (!site || !site.business.page_on) notFound()
  const b = site.business
  return (
    <main className="owner-main narrow">
      <Link href={`/admin/b/${b.id}`} className="back">{b.name}</Link>
      <h1 className="title">Their page</h1>
      <SiteSetup
        site={site}
        pageUrl={`${appUrl()}/p/${b.slug}`}
        actions={{
          pageText: pageTextAdminAction.bind(null, id), addService: addServiceAdminAction.bind(null, id),
          updateService: updateServiceAdminAction.bind(null, id), removeService: removeServiceAdminAction.bind(null, id),
          hours: hoursAdminAction.bind(null, id), rules: bookingRulesAdminAction.bind(null, id),
          addPhoto: addPhotoAdminAction.bind(null, id), removePhoto: removePhotoAdminAction.bind(null, id),
        }}
      />
    </main>
  )
}
