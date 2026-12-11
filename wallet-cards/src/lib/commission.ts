// Contractor commission and paid-up dates. Plain functions, no database,
// so the rules can be tested on their own.
//
// The rules:
// - A contractor earns on a client's first 12 paid months, then nothing more.
// - The rate is 25%, except on every 4th client (the 4th, 8th, 12th...),
//   where it is 75%. Clients are counted in the order they first pay, so a
//   shop that signs and never pays does not count.
// - The rate is fixed at that first payment and saved on the client, so a
//   later change to these rules does not rewrite what was already earned.

export const COMMISSION_MONTHS = 12
export const BASE_RATE = 0.25
export const FOURTH_RATE = 0.75

export function rateForClientNumber(n: number): number {
  return n > 0 && n % 4 === 0 ? FOURTH_RATE : BASE_RATE
}

// What one payment earns, given how many months this client had already paid
// for before it. A 3 month payment made in month 11 earns on 2 of its months.
export function commissionFor(p: { amount: number; months: number; priorMonths: number; rate: number }): number {
  const eligible = Math.max(0, Math.min(p.months, COMMISSION_MONTHS - p.priorMonths))
  return Math.round(p.amount * (eligible / p.months) * p.rate * 100) / 100
}

// Dates are plain 'YYYY-MM-DD' strings, in the shop's calendar.
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const target = new Date(Date.UTC(y, m - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, lastDay))   // 31 Jan + 1 month is 28 or 29 Feb, not 3 Mar
  return target.toISOString().slice(0, 10)
}

// A payment covers whole months, starting where the last one ended, or on the
// day it is paid if the client had fallen behind or never paid.
export function coverage(paidOn: string, months: number, lastCoversTo: string | null): { from: string; to: string } {
  const from = lastCoversTo && lastCoversTo > paidOn ? lastCoversTo : paidOn
  return { from, to: addMonths(from, months) }
}

export function money(n: number | string): string {
  return `TT$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}
