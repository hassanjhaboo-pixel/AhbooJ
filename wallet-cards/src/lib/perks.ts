// The extra perks: birthday treats, streaks, anniversaries and offers.
// Pure, no database, so the card, the counter and the owner's lists give the
// same answers and it can all be tested. Dates are Trinidad dates.

export const TZ = 'America/Port_of_Spain'
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export type Today = { iso: string; year: number; month: number; day: number; weekday: number }

export function todayTT(now: Date = new Date()): Today {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
      .formatToParts(now).map((p) => [p.type, p.value]),
  )
  const year = Number(parts.year), month = Number(parts.month), day = Number(parts.day)
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday)
  return { iso: `${parts.year}-${parts.month}-${parts.day}`, year, month, day, weekday }
}

// "2026-12-14" -> 14 Dec 2026 at noon UTC, so adding days never slips a date.
const fromIso = (iso: string) => new Date(`${iso}T12:00:00Z`)
export const isoDate = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10))
export const daysBetween = (fromIso_: string, toIso: string) => Math.round((fromIso(toIso).getTime() - fromIso(fromIso_).getTime()) / 864e5)

export function addDays(iso: string, n: number): string {
  const d = fromIso(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// "Tuesday 23 December". The year is left off; every date here is within months.
export function longDate(iso: string): string {
  const d = fromIso(iso)
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

// The Trinidad date of a moment, as "YYYY-MM-DD".
export function ttIso(at: Date): string {
  return todayTT(at).iso
}

// ---------- Birthdays ----------

// "03-14" -> "14 March"
export function birthdayLabel(md: string | null | undefined): string | null {
  if (!md || !/^\d{2}-\d{2}$/.test(md)) return null
  return `${Number(md.slice(3))} ${MONTHS[Number(md.slice(0, 2)) - 1]}`
}

export const birthdayMonth = (md: string | null | undefined, t: Today) => !!md && Number(md.slice(0, 2)) === t.month

// The treat can be used once, any day of their birthday month.
export function birthdayTreatReady(treat: string | null | undefined, md: string | null | undefined, usedThisYear: boolean, t: Today): boolean {
  return !!treat && birthdayMonth(md, t) && !usedThisYear
}

// Days until the end of this month, to say "ends in 9 days" truthfully.
export function daysLeftInMonth(t: Today): number {
  const last = new Date(Date.UTC(t.year, t.month, 0)).getUTCDate()
  return last - t.day
}

// ---------- Anniversaries ----------

// Days until their next card anniversary (0 = today) and which one it is.
// Only from the first anniversary on.
export function nextAnniversary(joinedIso: string, t: Today): { days: number; years: number } | null {
  const [jy, jm, jd] = joinedIso.split('-').map(Number)
  for (const y of [t.year, t.year + 1]) {
    // A 29 February join date is celebrated on 28 February in other years.
    const lastDay = new Date(Date.UTC(y, jm, 0)).getUTCDate()
    const iso = `${y}-${String(jm).padStart(2, '0')}-${String(Math.min(jd, lastDay)).padStart(2, '0')}`
    const days = daysBetween(t.iso, iso)
    if (days >= 0) return y - jy >= 1 ? { days, years: y - jy } : null
  }
  return null
}

export const yearsLabel = (n: number) => (n === 1 ? 'a year' : `${n} years`)

// ---------- Streak ----------

// Back by this date and the next visit earns the streak stamp.
export function streakDeadline(lastVisit: Date | null | undefined, streakDays: number | null | undefined): string | null {
  if (!lastVisit || !streakDays) return null
  return addDays(ttIso(lastVisit), streakDays)
}

// ---------- Offers ----------

export type Offer = {
  id: string
  title: string
  details: string | null
  treat: string | null
  bonus_stamps: number
  weekdays: string | null   // "2" = Tuesdays, "06" = weekends; null = every day
  starts_on: string         // YYYY-MM-DD
  ends_on: string
  audience: 'all' | 'due' | 'quiet' | 'once'
  message: string | null
  status: 'suggested' | 'live' | 'declined' | 'stopped'
  created_by: 'owner' | 'operator'
  note: string | null
}

export const AUDIENCE_LABEL: Record<Offer['audience'], string> = {
  all: 'Everyone who said yes to messages',
  due: 'Customers due back',
  quiet: 'Customers who have gone quiet',
  once: 'Customers who came once and not again',
}

export function offerRunsOn(o: Pick<Offer, 'status' | 'starts_on' | 'ends_on' | 'weekdays'>, t: Today): boolean {
  if (o.status !== 'live') return false
  if (t.iso < o.starts_on || t.iso > o.ends_on) return false
  return !o.weekdays || o.weekdays.includes(String(t.weekday))
}

export type OfferPhase = 'today' | 'upcoming' | 'between' | 'ended'

// Live offers: is it on today, starting later, on a day off (Tuesdays-only on a
// Friday), or over.
export function offerPhase(o: Offer, t: Today): OfferPhase {
  if (o.status !== 'live' || t.iso > o.ends_on) return 'ended'
  if (t.iso < o.starts_on) return 'upcoming'
  return offerRunsOn(o, t) ? 'today' : 'between'
}

const dayList = (w: string) => {
  const names = [...new Set(w.split(''))].sort().map((d) => WEEKDAYS[Number(d)] + 's')
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

// "until Sunday 14 December", "on Tuesdays until …", "today only". Always the
// real end date: no made-up urgency.
export function offerWhen(o: Pick<Offer, 'weekdays' | 'starts_on' | 'ends_on'>, t: Today): string {
  const days = o.weekdays && o.weekdays.length < 7 ? `on ${dayList(o.weekdays)} ` : ''
  if (o.starts_on > t.iso) return `${days}from ${longDate(o.starts_on)} to ${longDate(o.ends_on)}`
  if (o.ends_on === t.iso) return 'today only'
  if (daysBetween(t.iso, o.ends_on) === 1 && !days) return 'until tomorrow'
  return `${days}until ${longDate(o.ends_on)}`
}

export const bonusWords = (n: number) => (n <= 0 ? '' : n === 1 ? 'an extra stamp' : `${n} extra stamps`)

// Ready-made offers for the Trinidad and Tobago year. The owner picks one,
// changes anything, and sets the dates. `why` is shown to explain it.
export type OfferIdea = {
  key: string
  title: string
  details: string
  treat?: string
  bonus: number
  weekdays?: string
  days: number
  audience: Offer['audience']
  why: string
}

export const OFFER_IDEAS: OfferIdea[] = [
  { key: 'quiet-day', title: 'Double stamp Tuesdays', details: 'Every visit on a Tuesday earns an extra stamp.', bonus: 1, weekdays: '2', days: 28, audience: 'all',
    why: 'Moves visits from your busy days to a slow one. Pick your quietest weekday.' },
  { key: 'winback', title: 'Welcome back month', details: 'Come back this month and your visit counts double.', bonus: 1, days: 30, audience: 'quiet',
    why: 'People who have drifted away need a reason and a deadline, not a reminder alone.' },
  { key: 'second', title: 'Second visit bonus', details: 'Your second visit earns an extra stamp.', bonus: 1, days: 30, audience: 'once',
    why: 'The second visit is the one that turns a try-out into a regular.' },
  { key: 'carnival', title: 'Carnival ready', details: 'Book your Carnival week slot early, before the diary fills.', bonus: 1, days: 21, audience: 'all',
    why: 'Everyone wants to look their best for Carnival, so a reminder to book early is welcome, not pushy.' },
  { key: 'easter', title: 'Easter weekend glow', details: 'Get ready for the long weekend.', bonus: 1, days: 14, audience: 'all',
    why: 'A long weekend is a natural reason to book. A short window keeps it timely.' },
  { key: 'mothers-day', title: "Mother's Day", details: 'Bring Mum in this month and she gets a little extra.', treat: 'A little extra for Mum', bonus: 0, days: 14, audience: 'all',
    why: 'Gives customers a reason to bring someone new, who then gets their own card.' },
  { key: 'fathers-day', title: "Father's Day", details: 'Treat Dad this Father\'s Day.', treat: 'A small treat for Dad', bonus: 0, days: 14, audience: 'all',
    why: 'Same idea as Mother\'s Day, and a way to reach the men in your customers\' lives.' },
  { key: 'back-to-school', title: 'Back to school', details: 'Get sorted before the new term starts.', bonus: 1, days: 21, audience: 'all',
    why: 'Parents plan around the start of term, so a timely nudge lands well.' },
  { key: 'divali', title: 'Divali glow', details: 'Look your best for Divali.', bonus: 1, days: 14, audience: 'all',
    why: 'A festival people dress up for. Book the week before, when diaries fill.' },
  { key: 'eid', title: 'Eid celebration', details: 'Get ready for Eid.', bonus: 1, days: 14, audience: 'all',
    why: 'A celebration people prepare for. Respectful timing matters more than the offer.' },
  { key: 'christmas', title: 'Christmas season', details: 'Get ready for the parties. Book before the December rush.', bonus: 1, days: 30, audience: 'all',
    why: 'December is busy. Early bookings spread the load and fill the slow days first.' },
  { key: 'gift', title: 'Gift a friend', details: 'Bring a friend this month. They get their own card, and you both get a treat.', treat: 'A treat for you and your friend', bonus: 0, days: 30, audience: 'all',
    why: 'Customers who come through a friend tend to stay longer, so this grows your best kind of customer.' },
]

export const ideaByKey = (key: string | undefined) => OFFER_IDEAS.find((i) => i.key === key) ?? null
