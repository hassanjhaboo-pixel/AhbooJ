import { getPhoto } from '@/lib/site'

// A photo on a business page. Photos never change (a new one gets a new id),
// so phones may keep them, but only for a day: a removed photo should go.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const photo = await getPhoto((await params).id)
  if (!photo) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(photo.data), {
    headers: {
      'Content-Type': photo.mime,
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  })
}
