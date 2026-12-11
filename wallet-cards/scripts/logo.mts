// Set a business's logo without opening the app: tidies the picture exactly as
// the upload page does (same trim), then either saves it straight to a
// database or writes one SQL statement to run in Supabase.
//
//   npm run logo -- <picture> --slug <business-slug> [--no-trim] [--out <folder>]
//       writes logo-<slug>.webp (look at it) and logo-<slug>.sql (run it)
//   npm run logo -- <picture> --slug <business-slug> --apply
//       saves it to the database in DATABASE_URL
//   npm run logo -- --remove --slug <business-slug> [--apply]
//
// WebP at quality 90 keeps a flat logo near 10 KB, so the SQL stays small.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { findMark } from '../src/lib/logotrim.ts'

const SIZE = 512
const args = process.argv.slice(2)
const flag = (name: string) => args.includes(name)
const value = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const picture = args.find((a, i) => !a.startsWith('--') && !['--slug', '--out'].includes(args[i - 1] ?? ''))
const slug = value('--slug') ?? ''
const outDir = resolve(value('--out') ?? '.')

function fail(msg: string): never { console.error(msg); process.exit(1) }
if (!/^[a-z0-9-]{2,60}$/.test(slug)) fail('Give the business with --slug, the part after /j/ in its join link.')
if (!flag('--remove') && !picture) fail('Give the picture file first, e.g. npm run logo -- logo.jpg --slug my-shop')

export async function tidy(input: Buffer, trim: boolean): Promise<Buffer> {
  // Turn by the photo's own orientation, and work no bigger than 1024 px, like the browser.
  const { data, info } = await sharp(input).rotate()
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { bg, clear, box, side } = findMark(data, info.width, info.height, trim)
  const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1, k = SIZE / side
  const mw = Math.max(1, Math.min(SIZE, Math.round(bw * k))), mh = Math.max(1, Math.min(SIZE, Math.round(bh * k)))
  const mark = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .extract({ left: box.x0, top: box.y0, width: bw, height: bh })
    .resize(mw, mh).png().toBuffer()
  const background = clear ? { r: 0, g: 0, b: 0, alpha: 0 } : { r: bg[0], g: bg[1], b: bg[2], alpha: 1 }
  return sharp({ create: { width: SIZE, height: SIZE, channels: 4, background } })
    .composite([{ input: mark, left: Math.round((SIZE - mw) / 2), top: Math.round((SIZE - mh) / 2) }])
    .webp({ quality: 90 }).toBuffer()
}

// One statement, so the logo and its version number change together or not at all.
// Returns the business name and new version; no row back means no such slug.
function upsertSql(bytes: Buffer): string {
  return `WITH b AS (SELECT id FROM businesses WHERE slug = '${slug}'),
l AS (
  INSERT INTO business_logos (business_id, mime, data, updated_at)
  SELECT id, 'image/webp', decode('${bytes.toString('base64')}', 'base64'), now() FROM b
  ON CONFLICT (business_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, updated_at = now()
  RETURNING business_id)
UPDATE businesses SET logo_version = COALESCE(logo_version, 0) + 1
WHERE id IN (SELECT business_id FROM l) RETURNING name, slug, logo_version;
`
}
const removeSql = `WITH b AS (SELECT id FROM businesses WHERE slug = '${slug}'),
d AS (DELETE FROM business_logos WHERE business_id IN (SELECT id FROM b))
UPDATE businesses SET logo_version = NULL WHERE id IN (SELECT id FROM b) RETURNING name, slug, logo_version;
`

// With --apply, find the business before doing anything else.
const { db } = flag('--apply') ? await import('../src/lib/db.ts') : { db: null as never }
const business = flag('--apply') ? (await db()`SELECT id, name FROM businesses WHERE slug = ${slug}`)[0] : null
if (flag('--apply') && !business) { await db().end(); fail(`No business with the slug ${slug}.`) }

async function apply(bytes: Buffer | null) {
  const { saveLogo, removeLogo } = await import('../src/lib/logos.ts')
  const b = business!
  if (bytes) {
    const r = await saveLogo(b.id, bytes)
    if (!r.ok) fail(r.error)
    console.log(`Saved the logo for ${b.name}.`)
  } else {
    await removeLogo(b.id)
    console.log(`Removed the logo for ${b.name}. Cards show the first letter again.`)
  }
  await db().end()
}

if (flag('--remove')) {
  if (flag('--apply')) await apply(null)
  else { const f = join(outDir, `logo-${slug}-remove.sql`); writeFileSync(f, removeSql); console.log(`Wrote ${f}`) }
} else {
  const bytes = await tidy(readFileSync(picture!), !flag('--no-trim'))
  const img = join(outDir, `logo-${slug}.webp`)
  writeFileSync(img, bytes)
  console.log(`Wrote ${img} (${(bytes.length / 1024).toFixed(1)} KB, ${SIZE} x ${SIZE})`)
  if (flag('--apply')) await apply(bytes)
  else { const f = join(outDir, `logo-${slug}.sql`); writeFileSync(f, upsertSql(bytes)); console.log(`Wrote ${f}`) }
}
