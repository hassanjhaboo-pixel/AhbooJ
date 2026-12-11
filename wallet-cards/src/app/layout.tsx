import type { Metadata, Viewport } from 'next'
import { connection } from 'next/server'
import './globals.css'

export const metadata: Metadata = {
  title: process.env.BRAND_NAME ?? 'Loyalty card',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

// Every page is built per visit, so each one gets its own CSP nonce (see src/proxy.ts).
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection()
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
