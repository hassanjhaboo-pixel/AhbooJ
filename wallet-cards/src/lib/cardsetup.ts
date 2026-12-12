// Card setup: the look, the rewards and the back of the card.
// The owner edits their own business; the operator can edit any.
// Server code only, no Next.js imports.
import { db } from './db.ts'
import { normalizePhone } from './codes.ts'
import { cardColourProblem, isHex } from './contrast.ts'
import { DEFAULT_TEMPLATES, DETAILS, MESSAGE_KINDS, TEMPLATE_MAX, KIND_LABEL, unknownDetails } from './compose.ts'
import type { Business } from './cards.ts'
import type { Program } from './ladder.ts'

export type CardSetup = { business: Business; program: Program }

export async function getCardSetup(businessId: string): Promise<CardSetup | null> {
  const [b] = await db()`SELECT * FROM businesses WHERE id = ${businessId}`
  const [p] = await db()`SELECT * FROM programs WHERE business_id = ${businessId}`
  if (!b || !p) return null
  return { business: b as unknown as Business, program: p as unknown as Program }
}

type Result = { ok: true; warning?: string } | { ok: false; error: string }

const int = (v: string | undefined, fallback: number | null): number | null => {
  const t = (v ?? '').trim()
  if (!t) return fallback
  const n = Number(t)
  return Number.isInteger(n) ? n : NaN
}
const text = (v: string | undefined, max: number): string | null => {
  const t = (v ?? '').trim().replace(/\s+/g, ' ')
  return t ? t.slice(0, max) : null
}
const httpsOnly = (v: string | undefined): string | null | false => {
  const t = (v ?? '').trim()
  if (!t) return null
  return /^https:\/\/[^\s"<>]+$/.test(t) && t.length <= 300 ? t : false
}
// Accepts "@glow.nails", "glow.nails" or an instagram.com link.
export function cleanInstagram(v: string | undefined): string | null | false {
  let t = (v ?? '').trim()
  if (!t) return null
  t = t.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '')
  return /^[A-Za-z0-9._]{1,30}$/.test(t) ? t : false
}

// `levelsOn` is only passed by the operator; owners cannot switch levels on or off.
export async function saveCardSetup(businessId: string, f: Record<string, string | undefined>, opts: { levelsOn?: boolean } = {}): Promise<Result> {
  const current = await getCardSetup(businessId)
  if (!current) return { ok: false, error: 'Business not found.' }

  // Look
  const bg = (f.bg_color ?? '').trim(), fg = (f.fg_color ?? '').trim(), label = (f.label_color ?? '').trim()
  // Faint colours are the owner's choice: saved, with a note.
  if (![bg, fg, label].every(isHex)) return { ok: false, error: 'Pick the three card colours.' }
  const colourWarning = cardColourProblem(bg, fg, label)

  // Rewards
  const stampsNeeded = int(f.stamps_needed, null)
  if (stampsNeeded === null || Number.isNaN(stampsNeeded) || stampsNeeded < 2 || stampsNeeded > 20) return { ok: false, error: 'Stamps needed must be 2 to 20.' }
  const reward = text(f.reward_text, 60)
  if (!reward) return { ok: false, error: 'Type the reward, e.g. "A free gel manicure".' }
  const midStamp = int(f.mid_stamp, null)
  const midReward = text(f.mid_reward, 60)
  if ((midStamp === null) !== (midReward === null)) return { ok: false, error: 'For a halfway treat, fill in both the stamp number and the treat. Leave both empty for none.' }
  if (midStamp !== null && (Number.isNaN(midStamp) || midStamp < 1 || midStamp >= stampsNeeded)) return { ok: false, error: 'The halfway stamp must be lower than stamps needed.' }
  const headStart = int(f.head_start, 0)!
  if (Number.isNaN(headStart) || headStart < 0 || headStart > 3) return { ok: false, error: 'Free stamps on joining must be 0 to 3.' }
  const referral = int(f.referral_bonus, 0)!
  if (Number.isNaN(referral) || referral < 0 || referral > 5) return { ok: false, error: 'The friend bonus must be 0 to 5 stamps.' }
  const surprise = int(f.surprise_every, null)
  if (surprise !== null && (Number.isNaN(surprise) || surprise < 2 || surprise > 50)) return { ok: false, error: 'A surprise stamp can come every 2 to 50 visits, or leave it empty for none.' }

  // Extra perks: each is off when left empty or at 0.
  const birthdayTreat = text(f.birthday_treat, 60)
  const streak = int(f.streak_days, null)
  const comeback = int(f.comeback_bonus, 0)!
  if (Number.isNaN(comeback) || comeback < 0 || comeback > 3) return { ok: false, error: 'The welcome-back bonus must be 0 to 3 stamps.' }
  const second = int(f.second_bonus, 0)!
  if (Number.isNaN(second) || second < 0 || second > 2) return { ok: false, error: 'The second-visit bonus must be 0 to 2 stamps.' }
  const partner = text(f.partner_perk, 100)
  const packagesOn = f.packages_on === 'on', creditOn = f.credit_on === 'on'

  // Levels (Plus plan)
  const levelsOn = opts.levelsOn ?? current.program.levels_on
  const silver = text(f.silver_perk, 60), gold = text(f.gold_perk, 60), legacy = text(f.legacy_perk, 60)

  // Timing and sign-off
  const rebook = int(f.rebook_days, null)
  if (rebook === null || Number.isNaN(rebook) || rebook < 1 || rebook > 365) return { ok: false, error: 'Due back after must be 1 to 365 days.' }
  const lapsed = int(f.lapsed_days, null)
  if (lapsed === null || Number.isNaN(lapsed) || lapsed <= rebook || lapsed > 730) return { ok: false, error: 'Gone quiet after must be more days than due back, and at most 730.' }
  const signer = text(f.signer, 40) ?? 'the team'
  if (streak !== null && (Number.isNaN(streak) || streak < 3 || streak > 90 || streak >= lapsed)) {
    return { ok: false, error: `The streak window must be 3 to 90 days, and shorter than gone quiet (${lapsed} days). Leave it empty for none.` }
  }

  // Back of the card
  const logo = httpsOnly(f.logo_url)
  if (logo === false) return { ok: false, error: 'The logo link must start with https://' }
  const booking = httpsOnly(f.booking_url)
  if (booking === false) return { ok: false, error: 'The booking link must start with https://' }
  const instagram = cleanInstagram(f.instagram)
  if (instagram === false) return { ok: false, error: 'Check the Instagram name, e.g. glow.nails' }
  const waInput = (f.whatsapp ?? '').trim()
  const whatsapp = waInput ? normalizePhone(waInput) : null
  if (waInput && !whatsapp) return { ok: false, error: 'Check the WhatsApp number.' }
  const address = text(f.address, 120), hours = text(f.hours, 120)

  // Message wording: empty, or the same as the default, is stored as "use the default".
  const wording: Record<string, string | null> = {}
  for (const kind of MESSAGE_KINDS) {
    const raw = (f[`msg_${kind}`] ?? '').replace(/\r\n?/g, '\n').trim()
    if (raw.length > TEMPLATE_MAX) return { ok: false, error: `The ${KIND_LABEL[kind].toLowerCase()} message is too long. Keep it under ${TEMPLATE_MAX} characters.` }
    const unknown = unknownDetails(raw)
    if (unknown.length) {
      return { ok: false, error: `The ${KIND_LABEL[kind].toLowerCase()} message has {${unknown[0]}}, which is not a detail we know. You can use: ${Object.keys(DETAILS).map((d) => `{${d}}`).join(' ')}` }
    }
    wording[kind] = !raw || raw === DEFAULT_TEMPLATES[kind] ? null : raw
  }

  await db().begin(async (tx) => {
    await tx`
      UPDATE businesses SET bg_color = ${bg}, fg_color = ${fg}, label_color = ${label},
        logo_url = ${logo}, booking_url = ${booking}, instagram = ${instagram}, whatsapp = ${whatsapp},
        address = ${address}, hours = ${hours}
      WHERE id = ${businessId}
    `
    await tx`
      UPDATE programs SET stamps_needed = ${stampsNeeded}, reward_text = ${reward}, mid_stamp = ${midStamp}, mid_reward = ${midReward},
        head_start = ${headStart}, referral_bonus = ${referral}, surprise_every = ${surprise}, levels_on = ${levelsOn},
        silver_perk = ${silver}, gold_perk = ${gold}, legacy_perk = ${legacy},
        rebook_days = ${rebook}, lapsed_days = ${lapsed}, signer = ${signer},
        msg_rebook = ${wording.rebook}, msg_aftercare = ${wording.aftercare}, msg_winback = ${wording.winback}, msg_followup = ${wording.followup},
        msg_birthday = ${wording.birthday}, msg_anniversary = ${wording.anniversary}, msg_second = ${wording.second},
        birthday_treat = ${birthdayTreat}, streak_days = ${streak}, comeback_bonus = ${comeback}, second_bonus = ${second},
        partner_perk = ${partner}, packages_on = ${packagesOn}, credit_on = ${creditOn}
      WHERE business_id = ${businessId}
    `
  })
  return colourWarning ? { ok: true, warning: colourWarning.replace(' It needs', ' Customers may struggle to read it. For easy reading it needs') } : { ok: true }
}
