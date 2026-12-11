// "Add to Google Wallet": makes the pass on Google's side, then sends the
// customer to Google to save it. The card link (token) is the key, as on /c/.
import { saveLink } from '@/lib/gwallet'
import { underLimit } from '@/lib/limits'
import { appUrl, clientIp } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const back = `${appUrl()}/c/${encodeURIComponent(token)}`
  if (!(await underLimit(`gwallet:${await clientIp()}`, 30, 60))) return Response.redirect(`${back}?wallet=busy`, 303)
  try {
    const url = await saveLink(token, appUrl())
    if (!url) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
    return new Response(null, { status: 303, headers: { Location: url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  } catch (e) {
    console.error('google wallet: save failed', (e as Error).message)
    return Response.redirect(`${back}?wallet=error`, 303)
  }
}
