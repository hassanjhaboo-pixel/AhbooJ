// GET /api/health: says whether the app can reach its database.
// Anyone gets only ok: true or false. The plain-words diagnosis (which names the
// database server and user) is only shown to the operator, or to anyone before
// the operator login exists, when there is nothing to protect yet.
// Never shows DATABASE_URL, the password or the raw error, only a category.
import { db } from '@/lib/db'
import { currentAccount } from '@/lib/session'
import { operatorExists } from '@/lib/accounts'

type Check = { ok: boolean; problem?: string; fix?: string; demo_business?: boolean; string_reads_as?: Record<string, string> }

// The parts of DATABASE_URL that are not secret, so a typo can be spotted.
// The password itself is never shown, only whether there is one.
function describeUrl(): Record<string, string> {
  const raw = process.env.DATABASE_URL
  if (!raw) return { note: 'DATABASE_URL is empty on this deployment' }
  try {
    const u = new URL(raw.trim())
    return {
      user: decodeURIComponent(u.username) || '(none)',
      password: u.password ? 'present (hidden)' : 'MISSING',
      host: u.hostname,
      port: u.port || '(none)',
      database: u.pathname.replace(/^\//, '') || '(none)',
      leftover_brackets: /[\[\]]/.test(raw) ? 'YES, remove them' : 'no',
      spaces: /\s/.test(raw.trim()) ? 'YES, remove them' : 'no',
    }
  } catch {
    return { note: 'DATABASE_URL could not be read as a connection string at all' }
  }
}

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
  if (code === 'ENOTFOUND') {
    return { ok: false, problem: 'The server name in DATABASE_URL does not exist, most likely a typo.', fix: 'Compare "host" below letter by letter with the host Supabase shows under Connect, Direct, Transaction pooler.' }
  }
  if (['ENETUNREACH', 'ECONNREFUSED', 'ETIMEDOUT', 'CONNECT_TIMEOUT', 'EAI_AGAIN'].includes(code)) {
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
    body = { ...explain(err), string_reads_as: describeUrl() }
  }
  let mayKnow = false
  try { mayKnow = !(await operatorExists()) || (await currentAccount())?.role === 'operator' } catch { mayKnow = true /* no database yet: nothing to protect */ }
  const shown = mayKnow ? body : { ok: body.ok }
  return Response.json(shown, { status: body.ok ? 200 : 500, headers: { 'Cache-Control': 'no-store' } })
}
