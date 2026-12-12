// "Has anything changed?" for the console's live change log. Operator only.
// Each call also looks for changes made outside the app (at most every 20
// seconds per client), so a change made straight in the database shows up too.
import { currentAccount } from '@/lib/session'
import { logVersion, sweepOutsideChanges } from '@/lib/changelog'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const me = await currentAccount()
  if (!me || me.role !== 'operator') return Response.json({ v: '' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const b = new URL(req.url).searchParams.get('b')
  const id = b && /^[0-9a-f-]{36}$/i.test(b) ? b : null
  await sweepOutsideChanges(20, id ?? undefined)
  const v = await logVersion(id)
  return Response.json({ v }, { headers: { 'Cache-Control': 'no-store' } })
}
