import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { StateForm } from '@/components/StateForm'
import { currentAccount } from '@/lib/session'
import { loginAction } from './actions'

export const metadata: Metadata = { title: 'Log in', robots: { index: false } }

export default async function LoginPage() {
  const account = await currentAccount()
  if (account) redirect(account.role === 'operator' ? '/admin' : '/owner')

  return (
    <main className="page">
      <h1 className="title">Log in</h1>
      <p className="muted">For business owners and the card operator. Staff use the PIN on the counter screen instead.</p>
      <StateForm action={loginAction} submit="Log in" busy="Checking…">
        <div className="field">
          <label htmlFor="phone">WhatsApp number</label>
          <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="username" required />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
      </StateForm>
      <p className="muted small">Forgot your password? Message the person who set up your card and they will send you a new link.</p>
    </main>
  )
}
