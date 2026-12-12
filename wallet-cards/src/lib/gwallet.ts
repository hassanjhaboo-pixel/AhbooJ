// Google Wallet: the loyalty card as a pass in the customer's Google Wallet.
// Server code only, no Next.js imports.
//
// How it fits together:
// - Each business is one "loyalty class" (name, logo, colour).
// - Each customer is one "loyalty object" in that class (their stamps and scan code).
// - "Add to Google Wallet" makes sure both exist on Google's side, then sends the
//   customer to Google with a signed link that names only their object.
// - After a stamp, reward or undo, the object is rewritten so the pass on the
//   phone shows the new count. After the owner edits the card, the class is.
//
// Switched off until GOOGLE_WALLET_ISSUER_ID and GOOGLE_WALLET_KEY are set.
import { createSign } from 'node:crypto'
import { db } from './db.ts'
import { getCard, type CardView } from './cards.ts'
import { levelOf, nextLine } from './ladder.ts'
import { perkLines } from './cardperks.ts'

const API = 'https://walletobjects.googleapis.com/walletobjects/v1'
const SCOPE = 'https://www.googleapis.com/auth/wallet_object.issuer'
const TIMEOUT = 8000

type Config = { issuerId: string; email: string; key: string }

// GOOGLE_WALLET_KEY is the service account's JSON key file, pasted as is
// (or base64 of it, for hosts that mangle multi-line values).
export function walletConfig(env: Record<string, string | undefined> = process.env): Config | null {
  const issuerId = env.GOOGLE_WALLET_ISSUER_ID?.trim()
  const raw = env.GOOGLE_WALLET_KEY?.trim()
  if (!issuerId || !/^[0-9]{5,30}$/.test(issuerId) || !raw) return null
  try {
    const json = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))
    const key = String(json.private_key ?? '').replace(/\\n/g, '\n')
    const email = String(json.client_email ?? '')
    if (!key.includes('PRIVATE KEY') || !email.includes('@')) return null
    return { issuerId, email, key }
  } catch {
    return null
  }
}
export const walletOn = () => walletConfig() !== null

// ---------- Signing ----------
const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url')
export function signJwt(claims: Record<string, unknown>, key: string): string {
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const body = b64url(JSON.stringify(claims))
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(key)
  return `${head}.${body}.${b64url(sig)}`
}

let cached: { token: string; until: number } | null = null
async function accessToken(c: Config): Promise<string> {
  if (cached && cached.until > Date.now() + 60_000) return cached.token
  const now = Math.floor(Date.now() / 1000)
  const assertion = signJwt({ iss: c.email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, c.key)
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(TIMEOUT),
  })
  if (!res.ok) throw new Error(`Google login failed (${res.status})`)
  const j = (await res.json()) as { access_token: string; expires_in: number }
  cached = { token: j.access_token, until: Date.now() + j.expires_in * 1000 }
  return j.access_token
}
export const forgetAccessToken = () => { cached = null }

async function call(c: Config, method: string, path: string, body?: unknown): Promise<Response> {
  return fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken(c)}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT),
  })
}

// Make it exist with these details: add it, or replace it if it is already there.
async function upsert(c: Config, kind: 'loyaltyClass' | 'loyaltyObject', item: { id: string }): Promise<void> {
  const made = await call(c, 'POST', `/${kind}`, item)
  if (made.ok) return
  if (made.status !== 409) throw new Error(`Google Wallet ${kind} insert failed (${made.status}): ${(await made.text()).slice(0, 300)}`)
  const put = await call(c, 'PUT', `/${kind}/${encodeURIComponent(item.id)}`, item)
  if (!put.ok) throw new Error(`Google Wallet ${kind} update failed (${put.status}): ${(await put.text()).slice(0, 300)}`)
}

// Replace it only if it already exists. Returns false when Google has never heard of it.
async function update(c: Config, kind: 'loyaltyClass' | 'loyaltyObject', item: { id: string }): Promise<boolean> {
  const put = await call(c, 'PUT', `/${kind}/${encodeURIComponent(item.id)}`, item)
  if (put.status === 404) return false
  if (!put.ok) throw new Error(`Google Wallet ${kind} update failed (${put.status}): ${(await put.text()).slice(0, 300)}`)
  return true
}

// ---------- What the pass shows ----------
export const classId = (c: Config, businessId: string) => `${c.issuerId}.biz-${businessId}`
export const objectId = (c: Config, customerId: string) => `${c.issuerId}.card-${customerId}`
const text = (value: string) => ({ defaultValue: { language: 'en', value } })

export function passClass(c: Config, v: Pick<CardView, 'business'>, appUrl: string) {
  const b = v.business
  return {
    id: classId(c, b.id),
    issuerName: b.name,
    programName: `${b.name} rewards`,
    programLogo: {
      sourceUri: { uri: `${appUrl}/wallet-logo/${b.id}?v=${b.logo_version ?? 0}-${b.bg_color.slice(1)}` },
      contentDescription: text(`${b.name} logo`),
    },
    hexBackgroundColor: b.bg_color,
    countryCode: 'TT',
    reviewStatus: 'UNDER_REVIEW',
    multipleDevicesAndHoldersAllowedStatus: 'ONE_USER_ALL_DEVICES',
  }
}

export function passObject(c: Config, v: CardView, appUrl: string, perks: { id: string; header: string; body: string }[] = []) {
  const { business: b, program: p, customer, state: s } = v
  const level = levelOf(p, s)
  const rows = [
    { id: 'next', header: 'Next', body: nextLine(p, s) },
    { id: 'reward', header: 'Full card', body: p.reward_text },
    ...(level ? [{ id: 'level', header: 'Level', body: level }] : []),
    // Birthday, offers, package, credit: the most urgent first, at most 6.
    ...perks.slice(0, 6).map((x) => ({ id: `perk-${x.id}`.slice(0, 40), header: x.header, body: x.body })),
  ]
  return {
    id: objectId(c, customer.id),
    classId: classId(c, b.id),
    state: 'ACTIVE',
    accountId: customer.scan_code,
    accountName: customer.name,
    loyaltyPoints: { label: 'Stamps', balance: { string: `${Math.min(s.stamps, p.stamps_needed)} of ${p.stamps_needed}` } },
    secondaryLoyaltyPoints: { label: 'Visits', balance: { int: s.visits } },
    barcode: { type: 'QR_CODE', value: customer.scan_code, alternateText: customer.scan_code },
    textModulesData: rows,
    linksModuleData: {
      uris: [
        { id: 'card', uri: `${appUrl}/c/${customer.token}`, description: 'Open my card' },
        ...(b.whatsapp ? [{ id: 'wa', uri: `https://wa.me/${b.whatsapp.replace(/\D/g, '')}`, description: `Message ${b.name}` }] : []),
      ],
    },
  }
}

// ---------- Used by the app ----------

// The link behind "Add to Google Wallet". Makes sure the pass exists on
// Google's side first, so the signed link only needs to name it.
export async function saveLink(token: string, appUrl: string): Promise<string | null> {
  const c = walletConfig()
  if (!c) return null
  const v = await getCard(token)
  if (!v) return null
  await upsert(c, 'loyaltyClass', passClass(c, v, appUrl))
  const obj = passObject(c, v, appUrl, await walletPerks(v))
  await upsert(c, 'loyaltyObject', obj)
  await db()`UPDATE customers SET google_wallet_at = COALESCE(google_wallet_at, now()) WHERE id = ${v.customer.id}`
  const jwt = signJwt({
    iss: c.email, aud: 'google', typ: 'savetowallet', iat: Math.floor(Date.now() / 1000),
    origins: [appUrl], payload: { loyaltyObjects: [{ id: obj.id, classId: obj.classId }] },
  }, c.key)
  return `https://pay.google.com/gp/v/save/${jwt}`
}

// Perk lines, the ones happening now first. Never fails the sync.
async function walletPerks(v: CardView) {
  try {
    const lines = await perkLines(v)
    return [...lines.filter((x) => x.hot), ...lines.filter((x) => !x.hot)]
  } catch { return [] }
}

// After a stamp, reward or undo. Only for customers who added the pass.
// Never throws: a slow or failing Google must not break the counter.
export async function syncCustomer(customerId: string, appUrl: string): Promise<void> {
  const c = walletConfig()
  if (!c) return
  try {
    const [r] = await db()`SELECT token FROM customers WHERE id = ${customerId} AND google_wallet_at IS NOT NULL`
    if (!r) return
    const v = await getCard(r.token as string)
    if (v) await update(c, 'loyaltyObject', passObject(c, v, appUrl, await walletPerks(v)))
  } catch (e) {
    console.error('google wallet: card update failed', (e as Error).message)
  }
}

// After the owner changes the card (name, colour, logo, reward). The class
// carries the look; each pass's lines (reward, next step) are rewritten too.
export async function syncBusiness(businessId: string, appUrl: string): Promise<void> {
  const c = walletConfig()
  if (!c) return
  try {
    const rows = await db()`
      SELECT token FROM customers WHERE business_id = ${businessId} AND google_wallet_at IS NOT NULL ORDER BY google_wallet_at DESC LIMIT 200`
    if (rows.length === 0) return
    const first = await getCard(rows[0].token as string)
    if (!first) return
    await update(c, 'loyaltyClass', passClass(c, first, appUrl))
    for (const r of rows) {
      const v = await getCard(r.token as string)
      if (v) await update(c, 'loyaltyObject', passObject(c, v, appUrl, await walletPerks(v)))
    }
  } catch (e) {
    console.error('google wallet: card design update failed', (e as Error).message)
  }
}
