import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CardSetupFields } from '@/components/CardSetupFields'
import { StateForm } from '@/components/StateForm'
import { getCardSetup } from '@/lib/cardsetup'
import { requireOwner } from '@/lib/session'
import { saveCardAction } from '../actions'

export const metadata: Metadata = { title: 'Card setup', robots: { index: false } }

export default async function OwnerCardPage() {
  const me = await requireOwner()
  const setup = await getCardSetup(me.business_id)
  if (!setup) notFound()
  return (
    <main className="page">
      <Link href="/owner" className="back">Back</Link>
      <h1 className="title">Card setup</h1>
      <StateForm action={saveCardAction} submit="Save card" busy="Saving…">
        <CardSetupFields setup={setup} />
      </StateForm>
    </main>
  )
}
