import { bookingByToken, calendarFile } from '@/lib/booking'
import { appUrl } from '@/lib/session'

// The booking as a calendar file, with a reminder two hours before.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const view = await bookingByToken(token)
  if (!view || !['requested', 'confirmed'].includes(view.booking.status)) return new Response('Not found', { status: 404 })
  return new Response(calendarFile(view.booking, view.business, `${appUrl()}/bk/${token}`), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="booking.ics"',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}
