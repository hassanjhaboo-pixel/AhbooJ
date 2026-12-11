import { walletLogo } from '@/lib/walletlogo'

// The logo Google Wallet fetches for a business's passes. The address carries
// a version (?v=), so a new logo or colour is a new address.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const png = await walletLogo((await params).id)
  if (!png) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  })
}
