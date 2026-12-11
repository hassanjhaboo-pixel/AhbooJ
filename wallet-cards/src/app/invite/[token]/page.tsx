import type { Metadata } from 'next'
import { StateForm } from '@/components/StateForm'
import { inviteInfo } from '@/lib/accounts'
import { setPasswordAction } from './actions'

export const metadata: Metadata = { title: 'Set your password', robots: { index: false } }

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const info = await inviteInfo(token)
  if (!info) {
    return (
      <main className="page">
        <h1 className="title">Link expired</h1>
        <p className="muted">This link was already used or is more than 7 days old. Ask for a new one.</p>
      </main>
    )
  }
  return (
    <main className="page">
      <h1 className="title">Hi {info.name.split(' ')[0]}, set your password</h1>
      {info.businessName && <p className="muted">This is your login for {info.businessName}.</p>}
      <StateForm action={setPasswordAction.bind(null, token)} submit="Save and log in" busy="Saving…">
        <div className="field">
          <label htmlFor="password">New password</label>
          <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" />
          <span className="hint">At least 8 characters. You log in with your WhatsApp number and this password.</span>
        </div>
        <div className="field">
          <label htmlFor="confirm">Type it again</label>
          <input id="confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" />
        </div>
      </StateForm>
    </main>
  )
}
