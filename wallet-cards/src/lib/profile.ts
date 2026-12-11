// The client profile: private notes about a client and a shelf of their brand
// assets (logos, photos, artwork). Operator only. Server code, no Next.js imports.
// Every query is matched on the business id, so one client's kit never leaks into another's.
import sharp from 'sharp'
import { db } from './db.ts'
import { saveLogo, sniffImage } from './logos.ts'
import { addPhoto } from './site.ts'

type Result = { ok: true; message?: string } | { ok: false; error: string }
const uuid = (s: string) => (/^[0-9a-f-]{36}$/.test(s) ? s : '00000000-0000-0000-0000-000000000000')

export type ClientProfile = { audience: string | null; voice: string | null; fonts: string | null; goals: string | null; notes: string | null }
export const PROFILE_LIMITS: Record<keyof ClientProfile, number> = { audience: 500, voice: 500, fonts: 200, goals: 500, notes: 2000 }

export async function getProfile(businessId: string): Promise<ClientProfile> {
  const [r] = await db()`SELECT audience, voice, fonts, goals, notes FROM client_profiles WHERE business_id = ${businessId}`
  return (r as unknown as ClientProfile) ?? { audience: null, voice: null, fonts: null, goals: null, notes: null }
}

export async function saveProfile(businessId: string, f: Record<string, string>): Promise<Result> {
  const v = {} as Record<keyof ClientProfile, string | null>
  for (const [k, max] of Object.entries(PROFILE_LIMITS) as [keyof ClientProfile, number][]) {
    const t = (f[k] ?? '').trim().replace(/\r\n?/g, '\n')
    if (t.length > max) return { ok: false, error: `Keep "${k}" under ${max} characters.` }
    v[k] = t || null
  }
  await db()`
    INSERT INTO client_profiles (business_id, audience, voice, fonts, goals, notes, updated_at)
    VALUES (${businessId}, ${v.audience}, ${v.voice}, ${v.fonts}, ${v.goals}, ${v.notes}, now())
    ON CONFLICT (business_id) DO UPDATE SET audience = EXCLUDED.audience, voice = EXCLUDED.voice, fonts = EXCLUDED.fonts,
      goals = EXCLUDED.goals, notes = EXCLUDED.notes, updated_at = now()`
  return { ok: true, message: 'Notes saved.' }
}

// ---------- Brand assets ----------
export const ASSET_MAX = 30
export type Asset = { id: string; label: string; mime: string; width: number; height: number; size: number; created_at: Date }

export async function listAssets(businessId: string): Promise<Asset[]> {
  const rows = await db()`
    SELECT id, label, mime, width, height, length(data)::int AS size, created_at
    FROM brand_assets WHERE business_id = ${businessId} ORDER BY created_at DESC`
  return rows as unknown as Asset[]
}

const cleanLabel = (s: string) => s.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^\p{L}\p{N} ._()-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Picture'

// Kept sharp: up to 2400 px, PNG stays PNG (logos with see-through parts), the rest WebP.
export async function addAsset(businessId: string, bytes: Uint8Array, label: string): Promise<Result> {
  if (bytes.length < 100 || bytes.length > 2_000_000) return { ok: false, error: 'Pick a picture under 2 MB.' }
  const kind = sniffImage(bytes)
  if (!kind) return { ok: false, error: 'Use a PNG, JPG or WebP picture. Vector files (SVG, AI, PDF) are not taken; export a PNG first.' }
  let data: Buffer, width: number, height: number
  try {
    const img = sharp(Buffer.from(bytes), { limitInputPixels: 40_000_000, failOn: 'error' })
      .rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
    const out = kind === 'image/png' ? await img.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true })
      : await img.webp({ quality: 90 }).toBuffer({ resolveWithObject: true })
    data = out.data; width = out.info.width; height = out.info.height
  } catch { return { ok: false, error: 'That file could not be opened as a picture.' } }
  if (data.length > 2_500_000) return { ok: false, error: 'That picture is too detailed to keep. Try a smaller one.' }
  if (data.length < 100) return { ok: false, error: 'That picture is blank.' }
  const mime = kind === 'image/png' ? 'image/png' : 'image/webp'
  const added = await db().begin(async (tx) => {
    await tx`SELECT 1 FROM businesses WHERE id = ${businessId} FOR UPDATE`
    const [{ n }] = await tx`SELECT count(*)::int AS n FROM brand_assets WHERE business_id = ${businessId}`
    if (n >= ASSET_MAX) return false
    await tx`INSERT INTO brand_assets (business_id, label, mime, data, width, height)
             VALUES (${businessId}, ${cleanLabel(label)}, ${mime}, ${data}, ${width}, ${height})`
    return true
  })
  return added ? { ok: true, message: 'Added to the brand kit.' } : { ok: false, error: `A brand kit holds ${ASSET_MAX} pictures. Remove one first.` }
}

export async function removeAsset(businessId: string, id: string): Promise<void> {
  await db()`DELETE FROM brand_assets WHERE id = ${uuid(id)} AND business_id = ${businessId}`
}

export async function getAsset(id: string): Promise<{ label: string; mime: string; data: Buffer } | null> {
  const [r] = await db()`SELECT label, mime, data FROM brand_assets WHERE id = ${uuid(id)}`
  return r ? { label: r.label as string, mime: r.mime as string, data: r.data as Buffer } : null
}

async function assetBytes(businessId: string, id: string): Promise<Buffer | null> {
  const [r] = await db()`SELECT data FROM brand_assets WHERE id = ${uuid(id)} AND business_id = ${businessId}`
  return r ? (r.data as Buffer) : null
}

// One tap: this picture becomes the card logo (shrunk to fit the logo rules first).
export async function assetToLogo(businessId: string, id: string): Promise<Result> {
  const src = await assetBytes(businessId, id)
  if (!src) return { ok: false, error: 'That picture is gone. Reload the page.' }
  const png = sniffImage(src) === 'image/png'
  const small = await sharp(src).resize(512, 512, { fit: 'inside', withoutEnlargement: true })[png ? 'png' : 'webp']().toBuffer()
  const r = await saveLogo(businessId, new Uint8Array(small))
  return r.ok ? { ok: true, message: 'Now the card logo. The card, page and wallet pass show it.' } : r
}

// One tap: this picture goes on the business page's photos.
export async function assetToPhoto(businessId: string, id: string): Promise<Result> {
  const src = await assetBytes(businessId, id)
  if (!src) return { ok: false, error: 'That picture is gone. Reload the page.' }
  const small = await sharp(src).resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()
  const r = await addPhoto(businessId, new Uint8Array(small))
  return r.ok ? { ok: true, message: 'Added to their page photos.' } : r
}
