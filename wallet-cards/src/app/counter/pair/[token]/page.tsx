import type { Metadata } from 'next'
import { StateForm } from '@/components/StateForm'
import { pairingInfo } from '@/lib/devices'
import { pairAction } from './actions'

export const metadata: Metadata = { title: 'Set up counter', robots: { index: false } }

// Opening the link changes nothing: the button does. WhatsApp and other apps
// open links to make previews, and must not use the link up.
export default async function PairPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const info = await pairingInfo(token)
  if (!info) {
    return (
      <main className="page">
        <h1 className="title">This link does not work</h1>
        <p className="muted">Counter links last 30 minutes and work once. Make a new one from the dashboard.</p>
      </main>
    )
  }
  return (
    <main className="page">
      <h1 className="title">Make this the {info.businessName} counter</h1>
      <p className="muted">Do this on the shop’s own phone or tablet. Staff can then log in here with their PIN. Anyone else who opens the counter page sees nothing.</p>
      <StateForm action={pairAction.bind(null, token)} submit="Make this a counter screen" busy="Setting up…">
        <div className="field">
          <label htmlFor="label">Name this device</label>
          <input id="label" name="label" maxLength={40} placeholder="Front desk tablet" />
          <span className="hint">So you can tell your counter screens apart later.</span>
        </div>
      </StateForm>
    </main>
  )
}
