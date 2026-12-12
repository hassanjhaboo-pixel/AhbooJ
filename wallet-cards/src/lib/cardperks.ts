// The perk lines a customer sees on their card and in Google Wallet:
// birthday treat, offers, streak, second-visit and welcome-back bonuses,
// package sessions, credit and the partner perk. Server code only.
import { db } from './db.ts'
import type { CardView } from './cards.ts'
import { getBalance, money } from './balances.ts'
import { birthdayUsedThisYear, offersUsed } from './counter.ts'
import { currentOffers } from './offers.ts'
import {
  birthdayLabel, birthdayMonth, bonusWords, daysLeftInMonth, longDate, offerPhase, offerWhen,
  streakDeadline, todayTT, addDays, type Today,
} from './perks.ts'
import { lowerFirst } from './ladder.ts'

export type PerkLine = { id: string; header: string; body: string; hot?: boolean }

export async function perkLines(v: CardView, t: Today = todayTT()): Promise<PerkLine[]> {
  const { program: p, customer: c, state: s } = v
  const businessId = v.business.id
  const lines: PerkLine[] = []
  const [offers, used, bdayUsed, balance] = await Promise.all([
    currentOffers(businessId, t), offersUsed(c.id), p.birthday_treat ? birthdayUsedThisYear(c.id) : false,
    p.packages_on || p.credit_on ? getBalance(c.id) : null,
  ])

  if (p.birthday_treat) {
    if (birthdayMonth(c.birthday_md, t) && !bdayUsed) {
      const left = daysLeftInMonth(t)
      lines.push({ id: 'birthday', header: 'Happy birthday', hot: true,
        body: `Your treat: ${lowerFirst(p.birthday_treat)}. Yours any day until ${longDate(addDays(t.iso, left))}.` })
    } else if (!c.birthday_md) {
      lines.push({ id: 'birthday', header: 'Birthday treat', body: `${p.birthday_treat}, in your birthday month. Add your birthday below.` })
    } else {
      lines.push({ id: 'birthday', header: 'Birthday treat', body: `${p.birthday_treat}, in your birthday month (${birthdayLabel(c.birthday_md)}).` })
    }
  }

  for (const o of offers) {
    const phase = offerPhase(o, t)
    if (phase === 'ended') continue
    const parts = [
      o.details,
      o.treat && !used.has(o.id) ? `Treat: ${lowerFirst(o.treat)}, once.` : null,
      // The details usually say what the bonus is; only spell it out when they do not.
      o.bonus_stamps && !o.details ? `${bonusWords(o.bonus_stamps)[0].toUpperCase()}${bonusWords(o.bonus_stamps).slice(1)} per visit.` : null,
    ].filter(Boolean)
    if (!parts.length) continue
    lines.push({ id: `offer-${o.id.slice(0, 8)}`, header: o.title, hot: phase === 'today', body: `${parts.join(' ')} Runs ${offerWhen(o, t)}.` })
  }

  const days = c.last_visit_at ? Math.floor((Date.now() - new Date(c.last_visit_at).getTime()) / 864e5) : null
  if (p.streak_days) {
    const by = streakDeadline(c.last_visit_at, p.streak_days)
    // Straight after a visit this is the most useful line: the date to beat.
    if (by && by >= t.iso) {
      lines.push({ id: 'streak', header: 'Streak', hot: true, body: `Come back by ${longDate(by)} for a bonus stamp.` })
    } else {
      lines.push({ id: 'streak', header: 'Streak', body: `Come back within ${p.streak_days} days of a visit for a bonus stamp.` })
    }
  }
  if (p.second_bonus && s.visits === 1) {
    lines.push({ id: 'second', header: 'Second visit', hot: true, body: `Your next visit earns ${bonusWords(p.second_bonus)}.` })
  }
  if (p.comeback_bonus && days !== null && days >= p.lapsed_days) {
    lines.push({ id: 'comeback', header: 'Welcome back', hot: true, body: `We have missed you. Your next visit earns ${bonusWords(p.comeback_bonus)}.` })
  }
  if (balance && p.packages_on && balance.sessions > 0) {
    lines.push({ id: 'package', header: 'Package', body: `${balance.sessions} session${balance.sessions === 1 ? '' : 's'} left${balance.packageLabel ? ` (${balance.packageLabel})` : ''}.` })
  }
  if (balance && p.credit_on && balance.credit > 0) {
    lines.push({ id: 'credit', header: 'Credit', body: `${money(balance.credit)} to spend.` })
  }
  if (p.partner_perk) lines.push({ id: 'partner', header: 'Partner perk', body: p.partner_perk })
  return lines
}

// Customers can add their own birthday once. Changing it is done at the counter,
// so a treat cannot be moved from month to month.
export async function setOwnBirthday(token: string, md: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return false
  const rows = await db()`UPDATE customers SET birthday_md = ${md} WHERE token = ${token} AND birthday_md IS NULL RETURNING id`
  return rows.length === 1
}
