import { getLogo } from '@/lib/logos'

// A business's uploaded logo. The address changes (?v=) with every upload,
// so phones may keep a copy for a long time.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const logo = await getLogo((await params).id)
  if (!logo) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(logo.data), {
    headers: {
      'Content-Type': logo.mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  })
}
