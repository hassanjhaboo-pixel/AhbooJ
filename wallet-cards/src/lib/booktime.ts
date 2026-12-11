// Times for booking, worked out in the business's own time zone (Trinidad has no
// daylight saving, but this stays right if a business elsewhere uses it).
// Pure: no database, so it is tested in scripts/booktime.test.ts.

export const TZ = process.env.BUSINESS_TZ ?? 'America/Port_of_Spain'

const parts = (at: Date, tz: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(at).map((x) => [x.type, x.value]),
  )
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second }
}

// How many minutes the zone is ahead of UTC at that moment (Trinidad: -240).
function offsetMinutes(at: Date, tz: string): number {
  const p = parts(at, tz)
  return Math.round((Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - at.getTime()) / 60000)
}

// The moment that is `minutesOfDay` after midnight on `ymd`, local time.
export function zonedTime(ymd: string, minutesOfDay: number, tz = TZ): Date {
  const [y, m, d] = ymd.split('-').map(Number)
  const guess = Date.UTC(y, m - 1, d, 0, minutesOfDay)
  let at = guess - offsetMinutes(new Date(guess), tz) * 60000
  at = guess - offsetMinutes(new Date(at), tz) * 60000   // once more, in case the offset changed that day
  return new Date(at)
}

export function localYmd(at: Date, tz = TZ): string {
  const p = parts(at, tz)
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
}
export const isYmd = (s: string) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'))
export const weekdayOf = (ymd: string) => new Date(ymd + 'T12:00:00Z').getUTCDay()
export function addDays(ymd: string, n: number): string {
  const t = new Date(ymd + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10)
}

// "09:30" <-> 570
export const toMinutes = (hhmm: string) => { const m = /^([01]\d|2[0-3]):([0-5]\d)/.exec(hhmm); return m ? +m[1] * 60 + +m[2] : null }
export const toHhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export type DayHours = { opens: number; closes: number } | null   // minutes after midnight
export type Busy = { start: Date; end: Date }

// Start times on one day where a service of `minutes` fits inside opening
// hours, is at least `leadHours` from now, and fewer than `capacity`
// bookings already overlap it.
export function freeSlots(o: {
  ymd: string; hours: DayHours; step: number; minutes: number; now: Date; leadHours: number; capacity: number; busy: Busy[]; tz?: string
}): Date[] {
  if (!o.hours) return []
  const earliest = o.now.getTime() + o.leadHours * 3600_000
  const out: Date[] = []
  for (let t = o.hours.opens; t + o.minutes <= o.hours.closes; t += o.step) {
    const start = zonedTime(o.ymd, t, o.tz)
    if (start.getTime() < earliest) continue
    const end = new Date(start.getTime() + o.minutes * 60000)
    const overlapping = o.busy.filter((b) => b.start < end && b.end > start).length
    if (overlapping < o.capacity) out.push(start)
  }
  return out
}

const fmt = (opts: Intl.DateTimeFormatOptions) => (at: Date, tz = TZ) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts }).format(at)
// "Tue 14 Jan"
export const dayLabel = fmt({ weekday: 'short', day: 'numeric', month: 'short' })
// "Tuesday 14 January"
export const longDay = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
// "2:30pm"
export const timeLabel = (at: Date, tz = TZ) =>
  new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(at).replace(' ', '').toLowerCase()
export const hhmmLabel = (min: number) => timeLabel(zonedTime('2026-01-05', min, 'UTC'), 'UTC')

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
