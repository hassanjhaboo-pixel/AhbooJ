// Uploaded logos: checked, kept in the database, and served at /logo/<business id>.
// Server code only, no Next.js imports.
import { db } from './db.ts'

export const LOGO_MAX_BYTES = 400_000
type Mime = 'image/png' | 'image/jpeg' | 'image/webp'

// What a file really is, from its first bytes, not from its name or what the
// browser says. Only plain pictures: no SVG, which can carry scripts.
export function sniffImage(b: Uint8Array): Mime | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png'
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp'
  return null
}

export async function saveLogo(businessId: string, bytes: Uint8Array): Promise<{ ok: true } | { ok: false; error: string }> {
  if (bytes.length < 100) return { ok: false, error: 'Pick a picture first.' }
  if (bytes.length > LOGO_MAX_BYTES) return { ok: false, error: 'That picture is too big. Try a smaller one.' }
  const mime = sniffImage(bytes)
  if (!mime) return { ok: false, error: 'Use a PNG, JPG or WebP picture.' }
  await db().begin(async (tx) => {
    await tx`
      INSERT INTO business_logos (business_id, mime, data, updated_at) VALUES (${businessId}, ${mime}, ${Buffer.from(bytes)}, now())
      ON CONFLICT (business_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_at = now()
    `
    await tx`UPDATE businesses SET logo_version = COALESCE(logo_version, 0) + 1 WHERE id = ${businessId}`
  })
  return { ok: true }
}

export async function removeLogo(businessId: string): Promise<void> {
  await db().begin(async (tx) => {
    await tx`DELETE FROM business_logos WHERE business_id = ${businessId}`
    await tx`UPDATE businesses SET logo_version = NULL WHERE id = ${businessId}`
  })
}

export async function getLogo(businessId: string): Promise<{ mime: Mime; data: Buffer } | null> {
  if (!/^[0-9a-f-]{36}$/.test(businessId)) return null
  const [r] = await db()`SELECT mime, data FROM business_logos WHERE business_id = ${businessId}`
  return r ? { mime: r.mime as Mime, data: r.data as Buffer } : null
}

// Where a business's logo is shown from: an upload first, else an https link
// the owner pasted earlier, else none.
export function logoSrc(b: { id: string; logo_url: string | null; logo_version?: number | null }): string | null {
  if (b.logo_version) return `/logo/${b.id}?v=${b.logo_version}`
  return b.logo_url && /^https:\/\/[^\s"<>]+$/.test(b.logo_url) ? b.logo_url : null
}
