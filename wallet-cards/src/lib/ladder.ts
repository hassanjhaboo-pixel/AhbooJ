// The card rules: stamps, the halfway reward and the Silver, Gold and Legacy levels.
// Pure functions, no database, so the same answers show on the web card, the
// counter screen and (in step 7) the Apple and Google Wallet cards.

export type Program = {
  stamps_needed: number
  reward_text: string
  mid_stamp: number | null
  mid_reward: string | null
  head_start: number
  referral_bonus: number
  surprise_every: number | null
  levels_on: boolean
  silver_perk: string | null
  gold_perk: string | null
  legacy_perk: string | null
  rebook_days: number
  lapsed_days: number
  signer: string
  // Extra perks (011). Each is off until the owner sets it.
  birthday_treat?: string | null   // a treat in their birthday month
  streak_days?: number | null      // back within this many days: a bonus stamp
  comeback_bonus?: number          // stamps for coming back after going quiet
  second_bonus?: number            // stamps on top of the second visit
  partner_perk?: string | null     // a discount at a shop nearby
  packages_on?: boolean            // prepaid packages at the counter
  credit_on?: boolean              // store credit at the counter
  // Owner's own message wording (step 5). Empty means the default wording.
  msg_rebook?: string | null
  msg_aftercare?: string | null
  msg_winback?: string | null
  msg_followup?: string | null
  msg_birthday?: string | null
  msg_anniversary?: string | null
  msg_second?: string | null
}

export type CardState = {
  stamps: number     // stamps on the current card
  cards_done: number // full cards redeemed
  visits: number     // stamped visits, ever
  mid_used: boolean  // halfway reward already used on this card
}

export type Level = 'Member' | 'Silver' | 'Gold' | 'Legacy'

// Levels: joining makes you a Member, the first stamped visit makes you Silver,
// one finished card makes you Gold, two make you Legacy.
export function levelOf(p: Program, s: CardState): Level | null {
  if (!p.levels_on) return null
  if (s.cards_done >= 2) return 'Legacy'
  if (s.cards_done >= 1) return 'Gold'
  if (s.visits >= 1) return 'Silver'
  return 'Member'
}

export function levelPerk(p: Program, level: Level | null): string | null {
  if (level === 'Silver') return p.silver_perk
  if (level === 'Gold') return p.gold_perk
  if (level === 'Legacy') return p.legacy_perk
  return null
}

export const rewardReady = (p: Program, s: CardState) => s.stamps >= p.stamps_needed

export function midReady(p: Program, s: CardState): boolean {
  return p.mid_stamp !== null && !s.mid_used && s.stamps >= p.mid_stamp && !rewardReady(p, s)
}

const plural = (n: number, word: string) => `${n} more ${word}${n === 1 ? '' : 's'}`

// One line telling the customer what happens next. Shown under the stamps.
export function nextLine(p: Program, s: CardState): string {
  if (rewardReady(p, s)) return `Your reward is ready: ${p.reward_text}. Show this card at the counter.`
  if (midReady(p, s)) return `Unlocked: ${p.mid_reward}. Ask for it on your next visit.`
  if (p.mid_stamp !== null && p.mid_reward && !s.mid_used && s.stamps < p.mid_stamp) {
    return `${plural(p.mid_stamp - s.stamps, 'stamp')} to ${lowerFirst(p.mid_reward)}.`
  }
  return `${plural(p.stamps_needed - s.stamps, 'stamp')} to ${lowerFirst(p.reward_text)}.`
}

export function lowerFirst(text: string): string {
  // "A free visit" reads better mid-sentence as "a free visit". Only common
  // opening words are lowered, so a name such as "Kay's special" stays as typed.
  return /^(A|An|The|One|Free|Your|Half)\b/.test(text) ? text[0].toLowerCase() + text.slice(1) : text
}

// The stamp boxes to draw: one per stamp needed, with the halfway box marked.
export function stampBoxes(p: Program, s: CardState): { filled: boolean; mid: boolean; last: boolean }[] {
  return Array.from({ length: p.stamps_needed }, (_, i) => ({
    filled: i < Math.min(s.stamps, p.stamps_needed),
    mid: p.mid_stamp !== null && i === p.mid_stamp - 1,
    last: i === p.stamps_needed - 1,
  }))
}
