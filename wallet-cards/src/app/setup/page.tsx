import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { StateForm } from '@/components/StateForm'
import { operatorExists } from '@/lib/accounts'
import { setupAction } from './actions'

export const metadata: Metadata = { title: 'Set up', robots: { index: false } }

export default async function SetupPage() {
  await connection() // checked on every visit, never built ahead of time
  if (await operatorExists()) {
    return (
      <main className="page">
        <h1 className="title">Already set up</h1>
        <p className="muted">The operator login exists. <Link href="/login">Log in here.</Link></p>
      </main>
    )
  }
  return (
    <main className="page">
      <h1 className="title">Make the operator login</h1>
      <p className="muted">This page works once. It makes your own login for the console where you add businesses.</p>
      <StateForm action={setupAction} submit="Make my login" busy="Setting up…">
        <div className="field">
          <label htmlFor="code">Setup code</label>
          <input id="code" name="code" type="password" required autoComplete="off" />
          <span className="hint">The OPERATOR_SETUP_CODE you saved in Vercel.</span>
        </div>
        <div className="field">
          <label htmlFor="name">Your name</label>
          <input id="name" name="name" required maxLength={60} autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="phone">Your WhatsApp number</label>
          <input id="phone" name="phone" type="tel" inputMode="tel" required autoComplete="username" />
          <span className="hint">You log in with this number.</span>
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" />
          <span className="hint">At least 8 characters.</span>
        </div>
      </StateForm>
    </main>
  )
}
