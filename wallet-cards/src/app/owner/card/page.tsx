import type { Metadata } from 'next'
import { Explain } from '@/components/Explain'
import { notFound } from 'next/navigation'
import { CardSetupFields } from '@/components/CardSetupFields'
import { StateForm } from '@/components/StateForm'
import { LogoUpload } from '@/components/LogoUpload'
import { logoSrc } from '@/lib/logos'
import { getCardSetup } from '@/lib/cardsetup'
import { requireOwner } from '@/lib/session'
import { removeLogoAction, saveCardAction, uploadLogoAction } from '../actions'

export const metadata: Metadata = { title: 'Card setup', robots: { index: false } }

export default async function OwnerCardPage() {
  const me = await requireOwner()
  const setup = await getCardSetup(me.business_id)
  if (!setup) notFound()
  return (
    <main className="owner-main narrow">
      <h1 className="title">Card setup</h1>
      <section className="panel" id="logo">
        <h2>Logo</h2>
        <Explain>Your logo is what makes the card look like part of your shop, not an app. Upload a clear square picture; it is trimmed and sized for you.</Explain>
        <LogoUpload
          action={uploadLogoAction} removeAction={removeLogoAction}
          current={logoSrc(setup.business)} cardColour={setup.business.bg_color} textColour={setup.business.fg_color} name={setup.business.name}
        />
      </section>
      <StateForm action={saveCardAction} submit="Save card" busy="Saving…">
        <CardSetupFields setup={setup} />
      </StateForm>
    </main>
  )
}
