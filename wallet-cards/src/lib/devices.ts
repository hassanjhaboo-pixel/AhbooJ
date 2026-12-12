// Counter screens: a phone or tablet the owner has approved for a business.
// Staff PINs only work on these. Server code only, no Next.js imports.
import { db } from './db.ts'
import { newSecretToken, tokenHash } from './secrets.ts'

const PAIRING_MINUTES = 30

// A one-time link, good for 30 minutes, that turns the device it is opened on
// into a counter screen. Making a new link cancels any unused older one.
export async function createPairing(businessId: string): Promise<string> {
  const token = newSecretToken()
  await db().begin(async (tx) => {
    await tx`DELETE FROM counter_pairings WHERE business_id = ${businessId} AND used_at IS NULL`
    await tx`
      INSERT INTO counter_pairings (token_hash, business_id, expires_at)
      VALUES (${tokenHash(token)}, ${businessId}, now() + make_interval(mins => ${PAIRING_MINUTES}))
    `
  })
  return token
}

export async function pairingInfo(token: string): Promise<{ businessName: string; slug: string } | null> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null
  const [r] = await db()`
    SELECT b.name, b.slug FROM counter_pairings p JOIN businesses b ON b.id = p.business_id
    WHERE p.token_hash = ${tokenHash(token)} AND p.used_at IS NULL AND p.expires_at > now() AND b.status <> 'cancelled'
  `
  return r ? { businessName: r.name as string, slug: r.slug as string } : null
}

// Uses up the link and returns the device's own long-lived secret (kept in a cookie).
export async function redeemPairing(token: string, labelInput: string): Promise<{ ok: true; deviceToken: string; slug: string; businessId: string; label: string } | { ok: false; error: string }> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return { ok: false, error: 'This link does not work. Make a new one.' }
  const label = labelInput.trim().replace(/\s+/g, ' ').slice(0, 40) || 'Counter'
  const deviceToken = newSecretToken()
  const found = await db().begin(async (tx) => {
    const rows = await tx`
      UPDATE counter_pairings p SET used_at = now()
      FROM businesses b
      WHERE p.token_hash = ${tokenHash(token)} AND p.used_at IS NULL AND p.expires_at > now()
        AND b.id = p.business_id AND b.status <> 'cancelled'
      RETURNING p.business_id, b.slug
    `
    if (rows.length === 0) return null
    await tx`INSERT INTO counter_devices (token_hash, business_id, label) VALUES (${tokenHash(deviceToken)}, ${rows[0].business_id}, ${label})`
    return { slug: rows[0].slug as string, businessId: rows[0].business_id as string }
  })
  if (!found) return { ok: false, error: 'This link has expired or was already used. Make a new one.' }
  return { ok: true, deviceToken, slug: found.slug, businessId: found.businessId, label }
}

// Is this device approved for this business? Notes when it was last seen.
export async function deviceAllowed(deviceToken: string | undefined, businessId: string): Promise<boolean> {
  if (!deviceToken) return false
  const rows = await db()`
    UPDATE counter_devices SET last_seen_at = now()
    WHERE token_hash = ${tokenHash(deviceToken)} AND business_id = ${businessId}
    RETURNING 1
  `
  return rows.length > 0
}

export type CounterDevice = { label: string; created_at: Date; last_seen_at: Date }
export async function listDevices(businessId: string): Promise<CounterDevice[]> {
  const rows = await db()`SELECT label, created_at, last_seen_at FROM counter_devices WHERE business_id = ${businessId} ORDER BY created_at`
  return rows as unknown as CounterDevice[]
}

// "Remove all counter screens": every device has to be paired again, and
// whoever is logged in at a counter is logged out.
export async function forgetDevices(businessId: string): Promise<number> {
  const rows = await db()`DELETE FROM counter_devices WHERE business_id = ${businessId} RETURNING 1`
  await db()`DELETE FROM staff_sessions WHERE business_id = ${businessId}`
  return rows.length
}
