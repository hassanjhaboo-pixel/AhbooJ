// One line about where a client stands with money: trial days left, paid-up
// date, or a payment that is due. Plain function, used on several pages.

const iso = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10))
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5)
export const shortDate = (d: Date | string) =>
  new Date(iso(d) + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export type Standing = { text: string; warn: boolean }

export function standing(b: { status: string; trial_ends_on: Date | string | null; paid_until: Date | string | null }, today: string): Standing {
  if (b.status === 'cancelled') return { text: 'Cancelled', warn: false }
  if (b.status === 'paused') return { text: 'Paused', warn: false }
  if (b.status === 'trial') {
    if (!b.trial_ends_on) return { text: 'Free trial, no end date', warn: true }
    const left = daysBetween(today, iso(b.trial_ends_on))
    if (left > 1) return { text: `Free trial, ends in ${left} days (${shortDate(b.trial_ends_on)})`, warn: left <= 7 }
    if (left === 1) return { text: 'Free trial, ends tomorrow', warn: true }
    if (left === 0) return { text: 'Free trial ends today', warn: true }
    return { text: `Free trial ended ${-left} day${left === -1 ? '' : 's'} ago`, warn: true }
  }
  if (!b.paid_until) return { text: 'Paying, no payment recorded yet', warn: true }
  const left = daysBetween(today, iso(b.paid_until))
  if (left > 5) return { text: `Paid until ${shortDate(b.paid_until)}`, warn: false }
  if (left > 0) return { text: `Paid until ${shortDate(b.paid_until)}, due in ${left} day${left === 1 ? '' : 's'}`, warn: true }
  return { text: `Payment due since ${shortDate(b.paid_until)}`, warn: true }
}
