// The square logo Google Wallet shows (it crops it to a circle). PNG at
// 660px, as Google asks: the uploaded logo centred on the card colour, or a
// plain star mark in the card's own colours when there is no upload.
import sharp from 'sharp'
import { db } from './db.ts'
import { getLogo } from './logos.ts'

const SIZE = 660
const hex = (s: unknown, fallback: string) => (typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback)

function star(fg: string, bg: string): Buffer {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 80 : 190, a = -Math.PI / 2 + (i * Math.PI) / 5
    return `${(330 + r * Math.cos(a)).toFixed(1)},${(330 + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
    <rect width="${SIZE}" height="${SIZE}" fill="${bg}"/><polygon points="${pts}" fill="${fg}"/></svg>`)
}

export async function walletLogo(businessId: string): Promise<Buffer | null> {
  if (!/^[0-9a-f-]{36}$/.test(businessId)) return null
  const [b] = await db()`SELECT bg_color, fg_color FROM businesses WHERE id = ${businessId} AND status <> 'cancelled'`
  if (!b) return null
  const bg = hex(b.bg_color, '#1f3a32'), fg = hex(b.fg_color, '#ffffff')
  const logo = await getLogo(businessId)
  if (!logo) return sharp(star(fg, bg)).png().toBuffer()
  // Inside the circle Google cuts out, with room to spare.
  const inner = await sharp(logo.data).resize(420, 420, { fit: 'contain', background: bg }).png().toBuffer()
  return sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: bg } })
    .composite([{ input: inner, gravity: 'center' }]).png().toBuffer()
}
