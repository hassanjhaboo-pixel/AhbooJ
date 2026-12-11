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
