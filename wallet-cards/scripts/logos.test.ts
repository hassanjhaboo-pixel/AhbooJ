import { test } from 'node:test'
import assert from 'node:assert/strict'
import { logoSrc, sniffImage } from '../src/lib/logos.ts'

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(20).fill(0)])

test('only real PNG, JPEG and WebP pictures are accepted', () => {
  assert.equal(sniffImage(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), 'image/png')
  assert.equal(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0)), 'image/jpeg')
  assert.equal(sniffImage(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp')
  assert.equal(sniffImage(new TextEncoder().encode('<svg onload="alert(1)"></svg>')), null, 'no SVG')
  assert.equal(sniffImage(new TextEncoder().encode('<html><script>x</script>')), null)
  assert.equal(sniffImage(new Uint8Array([0x89, 0x50])), null, 'too short')
})

test('an upload wins over a pasted link, and only https links are used', () => {
  assert.equal(logoSrc({ id: 'b1', logo_url: 'https://x.test/a.png', logo_version: 3 }), '/logo/b1?v=3')
  assert.equal(logoSrc({ id: 'b1', logo_url: 'https://x.test/a.png', logo_version: null }), 'https://x.test/a.png')
  assert.equal(logoSrc({ id: 'b1', logo_url: 'javascript:alert(1)', logo_version: null }), null)
  assert.equal(logoSrc({ id: 'b1', logo_url: null }), null)
})

test('the trim finds the mark on a plain or see-through background', async () => {
  const { findMark } = await import('../src/lib/logotrim.ts')
  // 10 x 10, dark background, a gold block from (3,4) to (5,6)
  const w = 10, h = 10, px = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) px.set([24, 25, 27, 255], i * 4)
  for (let y = 4; y <= 6; y++) for (let x = 3; x <= 5; x++) px.set([199, 161, 88, 255], (y * w + x) * 4)
  const f = findMark(px, w, h, true)
  assert.deepEqual(f.box, { x0: 3, y0: 4, x1: 5, y1: 6 })
  assert.equal(f.clear, false)
  assert.ok(Math.abs(f.side - 3.6) < 1e-9, 'square is 1.2 x the mark')
  assert.deepEqual(findMark(px, w, h, false).box, { x0: 0, y0: 0, x1: 9, y1: 9 }, 'trim off keeps it all')
  const clear = new Uint8Array(w * h * 4); clear.set([0, 0, 0, 255], (2 * w + 7) * 4)
  assert.deepEqual(findMark(clear, w, h, true).box, { x0: 7, y0: 2, x1: 7, y1: 2 })
})
