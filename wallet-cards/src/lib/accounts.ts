// Logins for you (operator), business owners and counter staff. Server code only.
// No Next.js imports here, so this file can be tested with plain Node.
import { db } from './db.ts'
import { normalizePhone } from './codes.ts'
import { hashSecret, isValidPin, newSecretToken, PASSWORD_MIN, tokenHash, verifySecret } from './secrets.ts'

export type Account = {
  id: string; role: 'operator' | 'owner' | 'contractor'; business_id: string | null; contractor_id: string | null; name: string; phone: string
}
export type StaffMember = { id: string; business_id: string; label: string }

export const ACCOUNT_DAYS = 30
export const STAFF_HOURS = 12
const INVITE_DAYS = 7

// ---------- Too many wrong tries ----------
// Each key (one phone number, or one business's PIN pad) gets MAX_FAILURES
// tries, then a pause. A right answer clears the count.
const MAX_FAILURES = 5
const LOCK_MINUTES = 15
// Logins are counted three ways, so a stranger guessing at someone's number
// locks out only themselves: per number from one address (5 per 15 minutes),
// per number from anywhere (20 per hour), and per address across all numbers
// (20 per 15 minutes, which stops one machine trying a password on many numbers).
const PHONE_ANYWHERE = { max: 20, minutes: 60 }
const ONE_ADDRESS = { max: 20, minutes: 15 }

export async function isLocked(key: string): Promise<boolean> {
  const rows = await db()`SELECT 1 FROM login_throttle WHERE key = ${key} AND locked_until > now()`
  return rows.length > 0
}

// Wrong tries more than LOCK_MINUTES apart start a fresh count, so old mistakes
// do not add up to a lockout days later.
export async function recordFailure(key: string, max = MAX_FAILURES, minutes = LOCK_MINUTES): Promise<void> {
  await db()`
    INSERT INTO login_throttle (key, failures, updated_at) VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      failures = CASE WHEN login_throttle.updated_at < now() - make_interval(mins => ${minutes}) THEN 1
                      WHEN login_throttle.failures + 1 >= ${max} THEN 0 ELSE login_throttle.failures + 1 END,
      locked_until = CASE WHEN login_throttle.updated_at >= now() - make_interval(mins => ${minutes})
                               AND login_throttle.failures + 1 >= ${max}
                          THEN now() + make_interval(mins => ${minutes}) ELSE login_throttle.locked_until END,
      updated_at = now()
  `
}

export async function clearFailures(key: string): Promise<void> {
  await db()`DELETE FROM login_throttle WHERE key = ${key}`
}

export const LOCKED_MESSAGE = `Too many wrong tries. Wait ${LOCK_MINUTES} minutes and try again.`

// ---------- Accounts and sessions ----------
// Who may still log in: the operator always, an owner while their business is
// not cancelled, a contractor while you have not switched them off.
// (A fragment, so login and every page check agree.)
const stillAllowed = () => db()`(a.role = 'operator' OR (a.role = 'owner' AND b.status <> 'cancelled') OR (a.role = 'contractor' AND k.active))`
export type LoginResult = { ok: true; token: string; account: Account } | { ok: false; error: string }

export async function logIn(phoneInput: string, password: string, ip = 'unknown'): Promise<LoginResult> {
  const phone = normalizePhone(phoneInput)
  if (!phone || !password) return { ok: false, error: 'Type your WhatsApp number and password.' }
  // With no address known, skip the per-address count rather than lump every
  // such visitor into one bucket that a few strangers could fill.
  const here = `login:${phone}:${ip}`, anywhere = `login:${phone}`, address = ip === 'unknown' ? null : `loginip:${ip}`
  for (const k of [here, anywhere, address]) if (k && (await isLocked(k))) return { ok: false, error: LOCKED_MESSAGE }

  const rows = await db()`
    SELECT a.id, a.role, a.business_id, a.contractor_id, a.name, a.phone, a.password_hash
    FROM accounts a
    LEFT JOIN businesses b ON b.id = a.business_id
    LEFT JOIN contractors k ON k.id = a.contractor_id
    WHERE a.phone = ${phone} AND ${stillAllowed()}
  `
  const row = rows[0]
  const good = await verifySecret(password, (row?.password_hash as string) ?? null)
  if (!row || !good) {
    await recordFailure(here)
    await recordFailure(anywhere, PHONE_ANYWHERE.max, PHONE_ANYWHERE.minutes)
    if (address) await recordFailure(address, ONE_ADDRESS.max, ONE_ADDRESS.minutes)
    return { ok: false, error: 'That number and password do not match.' }
  }
  await clearFailures(here)
  await clearFailures(anywhere)
  const token = await startSession(row.id as string)
  return { ok: true, token, account: toAccount(row) }
}

export async function startSession(accountId: string): Promise<string> {
  const token = newSecretToken()
  await db()`
    INSERT INTO sessions (token_hash, account_id, expires_at)
    VALUES (${tokenHash(token)}, ${accountId}, now() + make_interval(days => ${ACCOUNT_DAYS}))
  `
  // For the operator console only. Never let it stop a login (for example if
  // db/004 has not been run yet).
  await db()`UPDATE accounts SET last_login_at = now() WHERE id = ${accountId}`.catch(() => {})
  return token
}

export async function accountForToken(token: string | undefined): Promise<Account | null> {
  if (!token) return null
  const rows = await db()`
    SELECT a.id, a.role, a.business_id, a.contractor_id, a.name, a.phone
    FROM sessions s JOIN accounts a ON a.id = s.account_id
    LEFT JOIN businesses b ON b.id = a.business_id
    LEFT JOIN contractors k ON k.id = a.contractor_id
    WHERE s.token_hash = ${tokenHash(token)} AND s.expires_at > now() AND ${stillAllowed()}
  `
  return rows[0] ? toAccount(rows[0]) : null
}

export async function endSession(token: string | undefined): Promise<void> {
  if (token) await db()`DELETE FROM sessions WHERE token_hash = ${tokenHash(token)}`
}

// "Log out everywhere": every device this account is logged in on, except the
// one holding keepToken (your own phone, when you log yourself out elsewhere).
export async function endAllSessions(accountId: string, keepToken?: string): Promise<number> {
  const keep = keepToken ? tokenHash(keepToken) : ''
  const rows = await db()`DELETE FROM sessions WHERE account_id = ${accountId} AND token_hash <> ${keep} RETURNING 1`
  return rows.length
}

// A business's owner and every counter screen, for example after a phone is lost.
export async function endBusinessSessions(businessId: string): Promise<number> {
  const a = await db()`DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE business_id = ${businessId}) RETURNING 1`
  const s = await db()`DELETE FROM staff_sessions WHERE business_id = ${businessId} RETURNING 1`
  return a.length + s.length
}

function toAccount(r: Record<string, unknown>): Account {
  return {
    id: r.id as string, role: r.role as Account['role'], business_id: (r.business_id as string) ?? null,
    contractor_id: (r.contractor_id as string) ?? null, name: r.name as string, phone: r.phone as string,
  }
}

export async function operatorExists(): Promise<boolean> {
  const rows = await db()`SELECT 1 FROM accounts WHERE role = 'operator' LIMIT 1`
  return rows.length > 0
}

export async function createOperator(name: string, phoneInput: string, password: string): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const phone = normalizePhone(phoneInput)
  const cleanName = name.trim()
  if (!cleanName) return { ok: false, error: 'Type your name.' }
  if (!phone) return { ok: false, error: 'Check your WhatsApp number.' }
  if (password.length < PASSWORD_MIN) return { ok: false, error: `Use at least ${PASSWORD_MIN} characters for the password.` }
  const hash = await hashSecret(password)
  const sql = db()
  // The advisory lock stops two setup forms sent at the same moment both making an operator.
  const id = await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(4242)`
    const existing = await tx`SELECT 1 FROM accounts WHERE role = 'operator'`
    if (existing.length > 0) return null
    const [row] = await tx`
      INSERT INTO accounts (role, name, phone, password_hash) VALUES ('operator', ${cleanName}, ${phone}, ${hash}) RETURNING id
    `
    return row.id as string
  })
  if (!id) return { ok: false, error: 'Setup is already done. Log in instead.' }
  return { ok: true, token: await startSession(id) }
}

// ---------- Invites: one-time links to set a password ----------
export async function createInvite(accountId: string): Promise<string> {
  const token = newSecretToken()
  const sql = db()
  await sql.begin(async (tx) => {
    // Only the newest link works.
    await tx`DELETE FROM invites WHERE account_id = ${accountId} AND used_at IS NULL`
    await tx`
      INSERT INTO invites (token_hash, account_id, expires_at)
      VALUES (${tokenHash(token)}, ${accountId}, now() + make_interval(days => ${INVITE_DAYS}))
    `
  })
  return token
}

export async function inviteInfo(token: string): Promise<{ name: string; businessName: string | null } | null> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null
  const rows = await db()`
    SELECT a.name, b.name AS business_name
    FROM invites i JOIN accounts a ON a.id = i.account_id
    LEFT JOIN businesses b ON b.id = a.business_id
    WHERE i.token_hash = ${tokenHash(token)} AND i.used_at IS NULL AND i.expires_at > now()
  `
  return rows[0] ? { name: rows[0].name as string, businessName: (rows[0].business_name as string) ?? null } : null
}

export async function redeemInvite(token: string, password: string): Promise<{ ok: true; token: string; account: Account } | { ok: false; error: string }> {
  if (password.length < PASSWORD_MIN) return { ok: false, error: `Use at least ${PASSWORD_MIN} characters.` }
  const hash = await hashSecret(password)
  const sql = db()
  const account = await sql.begin(async (tx) => {
    const rows = await tx`
      UPDATE invites SET used_at = now()
      WHERE token_hash = ${tokenHash(token)} AND used_at IS NULL AND expires_at > now()
      RETURNING account_id
    `
    if (rows.length === 0) return null
    const id = rows[0].account_id as string
    await tx`UPDATE accounts SET password_hash = ${hash} WHERE id = ${id}`
    // A new password logs out every other device.
    await tx`DELETE FROM sessions WHERE account_id = ${id}`
    const [a] = await tx`SELECT id, role, business_id, contractor_id, name, phone FROM accounts WHERE id = ${id}`
    return toAccount(a)
  })
  if (!account) return { ok: false, error: 'This link has expired or was already used. Ask for a new one.' }
  return { ok: true, token: await startSession(account.id), account }
}

// ---------- Staff PINs ----------
export async function listStaff(businessId: string): Promise<StaffMember[]> {
  const rows = await db()`
    SELECT id, business_id, label FROM staff WHERE business_id = ${businessId} AND active ORDER BY label
  `
  return rows as unknown as StaffMember[]
}

export async function addStaff(businessId: string, labelInput: string, pin: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const label = labelInput.trim()
  if (!label || label.length > 30) return { ok: false, error: 'Type a name of up to 30 letters.' }
  if (!isValidPin(pin)) return { ok: false, error: 'The PIN must be 4 to 6 digits.' }
  // Each PIN must point to one person, so it cannot match anyone else's.
  const existing = await db()`SELECT pin_hash FROM staff WHERE business_id = ${businessId} AND active`
  for (const s of existing) {
    if (await verifySecret(pin, s.pin_hash as string)) return { ok: false, error: 'Someone already uses that PIN. Pick another.' }
  }
  await db()`INSERT INTO staff (business_id, label, pin_hash) VALUES (${businessId}, ${label}, ${await hashSecret(pin)})`
  return { ok: true }
}

export async function removeStaff(businessId: string, staffId: string): Promise<void> {
  const sql = db()
  await sql.begin(async (tx) => {
    await tx`UPDATE staff SET active = false WHERE id = ${staffId} AND business_id = ${businessId}`
    await tx`DELETE FROM staff_sessions WHERE staff_id = ${staffId}`
  })
}

export async function staffLogIn(businessId: string, pin: string): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const key = `pin:${businessId}`
  if (await isLocked(key)) return { ok: false, error: LOCKED_MESSAGE }
  if (!isValidPin(pin)) return { ok: false, error: 'Type your 4 to 6 digit PIN.' }
  const staff = await db()`SELECT id, pin_hash FROM staff WHERE business_id = ${businessId} AND active`
  let match: string | null = null
  for (const s of staff) {
    if (await verifySecret(pin, s.pin_hash as string)) { match = s.id as string; break }
  }
  if (!match) {
    await recordFailure(key)
    return { ok: false, error: 'Wrong PIN.' }
  }
  await clearFailures(key)
  const token = newSecretToken()
  await db()`
    INSERT INTO staff_sessions (token_hash, staff_id, business_id, expires_at)
    VALUES (${tokenHash(token)}, ${match}, ${businessId}, now() + make_interval(hours => ${STAFF_HOURS}))
  `
  return { ok: true, token }
}

export async function staffForToken(token: string | undefined, businessId: string): Promise<StaffMember | null> {
  if (!token) return null
  const rows = await db()`
    SELECT st.id, st.business_id, st.label
    FROM staff_sessions ss JOIN staff st ON st.id = ss.staff_id
    WHERE ss.token_hash = ${tokenHash(token)} AND ss.business_id = ${businessId}
      AND ss.expires_at > now() AND st.active
  `
  return (rows[0] as unknown as StaffMember) ?? null
}

export async function endStaffSession(token: string | undefined): Promise<void> {
  if (token) await db()`DELETE FROM staff_sessions WHERE token_hash = ${tokenHash(token)}`
}
