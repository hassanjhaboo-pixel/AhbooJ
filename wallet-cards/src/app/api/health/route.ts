// GET /api/health: says in plain words whether the app can reach its database.
// Never shows DATABASE_URL, the password or the raw error, only a category.
import { db } from '@/lib/db'

type Check = { ok: boolean; problem?: string; fix?: string; demo_business?: boolean }

function explain(err: unknown): Check {
  const e = err as { code?: string; message?: string; errno?: string }
  const code = e.code ?? e.errno ?? ''
  const msg = e.message ?? ''
  if (msg.includes('DATABASE_URL is not set')) {
    return { ok: false, problem: 'DATABASE_URL is not set on this deployment.', fix: 'Add it in Vercel, Settings, Environment Variables, tick Production, then redeploy.' }
  }
  if (err instanceof TypeError || /Invalid URL/i.test(msg)) {
    return { ok: false, problem: 'DATABASE_URL is not a valid connection string.', fix: 'Copy the Transaction pooler string again. If the password has symbols like @ # / ?, reset it to letters and numbers.' }
  }
  if (code === '28P01') {
    return { ok: false, problem: 'The database password in DATABASE_URL is wrong.', fix: 'Reset the database password in Supabase, put the new one in the string, update it in Vercel, redeploy.' }
  }
  if (/circuit breaker/i.test(msg)) {
    return { ok: false, problem: 'The pooler has paused logins after too many failed attempts.', fix: 'Fix the password or user in DATABASE_URL, redeploy, then wait about 5 minutes and try again.' }
  }
  if (/tenant.{0,4}user.*not found/i.test(msg)) {
    return { ok: false, problem: 'The user name in DATABASE_URL is not recognised.', fix: 'Copy the Transaction pooler string again. The user part should look like postgres.abcdefghijkl.' }
  }
  if (['ENOTFOUND', 'ENETUNREACH', 'ECONNREFUSED', 'ETIMEDOUT', 'CONNECT_TIMEOUT', 'EAI_AGAIN'].includes(code)) {
    return { ok: false, problem: `Could not reach the database server (${code}).`, fix: 'Use the Transaction pooler string (pooler.supabase.com, port 6543), not the direct connection.' }
  }
  if (code === '42P01') {
    return { ok: false, problem: 'Connected, but the tables are missing.', fix: 'Run block 1 (001_core.sql) in the SQL Editor of the Supabase project this string belongs to.' }
  }
  // Server messages never include the password, but scrub anything shaped like a connection string anyway.
  const said = msg.replace(/postgres(ql)?:\/\/\S+/gi, '[connection string]').slice(0, 200)
  return { ok: false, problem: `Unexpected database error${code ? ` (${code})` : ''}: ${said}`, fix: 'Send this message to Claude.' }
}

export async function GET() {
  let body: Check
  try {
    const rows = await db()`SELECT EXISTS (SELECT 1 FROM businesses WHERE slug = 'demo-nails') AS demo`
    body = { ok: true, demo_business: rows[0].demo as boolean }
    if (!body.demo_business) body.fix = 'Connected. Run block 2 (seed_demo.sql) to add the demo business.'
  } catch (err) {
    body = explain(err)
  }
  return Response.json(body, { status: body.ok ? 200 : 500, headers: { 'Cache-Control': 'no-store' } })
}
