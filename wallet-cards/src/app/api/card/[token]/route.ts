// A tiny "has my card changed?" answer for the customer's card page.
// It returns only a version string, nothing about the customer.
import { cardVersion } from '@/lib/cards'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const v = await cardVersion(token)
  return Response.json({ v }, { status: v ? 200 : 404, headers: { 'Cache-Control': 'no-store' } })
}
