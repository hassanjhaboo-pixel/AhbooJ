// One Postgres connection pool for the whole app. Server code only: never import
// this from a file that starts with 'use client'.
//
// On Vercel, DATABASE_URL is Supabase's "Transaction pooler" connection string
// (port 6543). The pooler cannot keep prepared statements between requests, so
// they are turned off.
import postgres from 'postgres'

type Sql = ReturnType<typeof postgres>
const cache = globalThis as unknown as { __walletSql?: Sql }

export function db(): Sql {
  if (cache.__walletSql) return cache.__walletSql
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.')
  cache.__walletSql = postgres(url, { prepare: false, max: 5, idle_timeout: 20 })
  return cache.__walletSql
}
