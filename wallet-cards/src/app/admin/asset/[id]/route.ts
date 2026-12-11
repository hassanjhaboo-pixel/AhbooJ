// A picture from a client's brand kit. Only the operator can open these.
import { getAsset } from '@/lib/profile'
import { currentAccount } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentAccount()
  if (!me || me.role !== 'operator') return new Response('Not found', { status: 404 })
  const a = await getAsset((await params).id)
  if (!a) return new Response('Not found', { status: 404 })
  const download = new URL(req.url).searchParams.has('download')
  const name = `${a.label.replace(/[^A-Za-z0-9._ -]/g, '').trim() || 'picture'}.${a.mime === 'image/png' ? 'png' : 'webp'}`
  return new Response(new Uint8Array(a.data), {
    headers: {
      'Content-Type': a.mime,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
      ...(download ? { 'Content-Disposition': `attachment; filename="${name}"` } : {}),
    },
  })
}
