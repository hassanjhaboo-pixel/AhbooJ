import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CardSetupFields } from '@/components/CardSetupFields'
import { StateForm } from '@/components/StateForm'
import { LogoUpload } from '@/components/LogoUpload'
import { logoSrc } from '@/lib/logos'
import { getCardSetup } from '@/lib/cardsetup'
import { requireOperator } from '@/lib/session'
import { removeLogoAdminAction, saveCardAdminAction, uploadLogoAdminAction } from '../../../actions'

export const metadata: Metadata = { title: 'Card setup', robots: { index: false } }

export default async function AdminCardPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperator()
  const { id } = await params
  const setup = /^[0-9a-f-]{36}$/.test(id) ? await getCardSetup(id) : null
  if (!setup) notFound()
  return (
    <main className="owner-main narrow">
      <Link href={`/admin/b/${id}`} className="back">Back to {setup.business.name}</Link>
      <h1 className="title">Card setup</h1>
      <section className="panel" id="logo">
        <h2>Logo</h2>
        <LogoUpload
          action={uploadLogoAdminAction.bind(null, id)} removeAction={removeLogoAdminAction.bind(null, id)}
          current={logoSrc(setup.business)} cardColour={setup.business.bg_color} textColour={setup.business.fg_color} name={setup.business.name}
        />
      </section>
      <StateForm action={saveCardAdminAction.bind(null, id)} submit="Save card" busy="Saving…">
        <CardSetupFields setup={setup} operator />
      </StateForm>
    </main>
  )
}
