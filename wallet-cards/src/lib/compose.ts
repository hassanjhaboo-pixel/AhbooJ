// Writing the WhatsApp messages: rebook, aftercare and win-back.
// Pure, no database, so it can be tested and used anywhere.
//
// A template is plain text with details in braces, e.g. "Hi {first}".
// One rule keeps templates simple for owners: a line that uses a detail we
// do not have is left out. So "Ready for your {usual} again?" only appears
// when staff have saved the customer's usual, and "Or book online: {booking}"
// only when the business has a booking link.
import { lowerFirst, nextLine, type CardState, type Program } from './ladder.ts'

export type MessageKind = 'aftercare' | 'followup' | 'rebook' | 'winback' | 'birthday' | 'anniversary' | 'second'
export const MESSAGE_KINDS: MessageKind[] = ['aftercare', 'followup', 'rebook', 'winback', 'birthday', 'anniversary', 'second']
export const KIND_LABEL: Record<MessageKind, string> = {
  aftercare: 'Aftercare', followup: 'Follow-up', rebook: 'Rebook', winback: 'Win-back',
  birthday: 'Birthday', anniversary: 'Card anniversary', second: 'Second visit',
}

// When each message fits, shown to the owner and staff.
export const KIND_WHEN: Record<MessageKind, string> = {
  aftercare: 'Same day, after their visit.',
  followup: 'A few days after a visit, to check how it is holding up.',
  rebook: 'When they are due back.',
  winback: 'When they have gone quiet.',
  birthday: 'In their birthday month.',
  anniversary: 'Around the day they got their card, from one year on.',
  second: 'After a first visit, to bring them back a second time.',
}

export const DETAILS = {
  first: 'their first name',
  business: 'your business name',
  since_visit: 'time since their last visit, e.g. "about 3 weeks" (left out if they have not had a visit)',
  since_joined: 'time since they joined (left out once they have had a visit)',
  usual: 'their usual, as saved at the counter',
  stamps: 'stamps on their card, e.g. "3 stamps" (left out at 0)',
  progress: 'what is next on their card, e.g. "2 more stamps to a free gel set."',
  reward: 'the reward on a full card',
  booking: 'your booking link',
  review: 'your Google review link',
  card: 'their card link',
  signer: 'who messages are signed by',
  treat: 'your birthday treat (left out if you have none)',
  years: 'how long they have had your card, e.g. "a year"',
  second_bonus: 'the second-visit bonus, e.g. "an extra stamp" (left out if off)',
  offer: 'the offer name (offer messages only)',
  offer_details: 'what the offer is (offer messages only)',
  offer_treat: 'the offer treat (offer messages only)',
  offer_bonus: 'the offer bonus, e.g. "an extra stamp" (offer messages only)',
  ends: 'when the offer runs, e.g. "until Sunday 14 December" (offer messages only)',
} as const
export type Detail = keyof typeof DETAILS
export type MessageDetails = Record<Detail, string>

export const DEFAULT_TEMPLATES: Record<MessageKind, string> = {
  rebook: [
    "Hi {first}, it's been {since_visit} since your last visit to {business}.",
    "Hi {first}, you got your {business} card {since_joined} ago and we haven't seen you yet.",
    'Ready for your {usual} again?',
    '{progress}',
    "Reply here and we'll find you a time.",
    'Or book online: {booking}',
    'From {signer}',
  ].join('\n'),
  followup: [
    "Hi {first}, it's {business}. Just checking in after your last visit.",
    'How is your {usual} holding up?',
    "If anything needs fixing, reply here and we'll sort it out.",
    '{progress}',
    'From {signer}',
  ].join('\n'),
  aftercare: [
    'Thanks for coming in today, {first}!',
    '{progress}',
    'Your card: {card}',
    'If you liked it, a quick Google review helps us a lot: {review}',
    "If anything isn't right, just reply here.",
    'From {signer}',
  ].join('\n'),
  winback: [
    "Hi {first}, we haven't seen you at {business} in {since_visit}. We'd love to have you back.",
    "Hi {first}, you got your {business} card {since_joined} ago. We'd love to see you.",
    'Your card still has {stamps} on it.',
    '{progress}',
    "Reply here and we'll find you a time.",
    'Or book online: {booking}',
    'From {signer}',
  ].join('\n'),
  birthday: [
    'Happy birthday, {first}!',
    'Your birthday treat at {business} is waiting: {treat}. It is yours any day this month.',
    "Reply here and we'll find you a time.",
    'Or book online: {booking}',
    'From {signer}',
  ].join('\n'),
  anniversary: [
    "Hi {first}, it's been {years} since you got your {business} card. Thank you for sticking with us.",
    '{progress}',
    'Reply here any time you want to come in.',
    'From {signer}',
  ].join('\n'),
  second: [
    'Hi {first}, thanks for trying {business}. We hope you loved it.',
    'Come back for a second visit and you get {second_bonus} on top.',
    '{progress}',
    "Reply here and we'll find you a time.",
    'Or book online: {booking}',
    'From {signer}',
  ].join('\n'),
}

// The standard wording for an offer. Each offer can have its own.
export const OFFER_TEMPLATE = [
  'Hi {first}, {offer} at {business}, {ends}.',
  '{offer_details}',
  'Your treat: {offer_treat}. Once per person.',
  'You get {offer_bonus} per visit while it runs.',
  '{progress}',
  "Reply here and we'll find you a time.",
  'Or book online: {booking}',
  'From {signer}',
].join('\n')

export const TEMPLATE_MAX = 700
const PLACEHOLDER = /\{([a-z_]+)\}/g

// Any {word} in a template that is not one of the details above.
export function unknownDetails(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER)].map((m) => m[1]).filter((name) => !(name in DETAILS))
}

export function fillTemplate(template: string, details: MessageDetails): string {
  const lines = template.replace(/\r\n?/g, '\n').split('\n').flatMap((line) => {
    const used = [...line.matchAll(PLACEHOLDER)].map((m) => m[1]).filter((name): name is Detail => name in DETAILS)
    if (used.some((name) => !details[name].trim())) return []
    return [line.replace(PLACEHOLDER, (whole, name: string) => (name in DETAILS ? details[name as Detail] : whole)).trimEnd()]
  })
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export function timeSince(days: number): string {
  if (days < 1) return 'less than a day'
  if (days < 14) return `${days} day${days === 1 ? '' : 's'}`
  if (days < 60) return `about ${Math.round(days / 7)} weeks`
  if (days < 365) return `about ${Math.round(days / 30)} months`
  return 'over a year'
}

// "Gel fill, French tip" reads better mid-sentence as "gel fill, French tip".
// A word in capitals, like "OPI gel", is left as typed.
function midSentence(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text
}

export type ComposeInput = {
  customerName: string
  usual: string | null
  visited: boolean
  days: number          // since last visit, or since joining if no visit yet
  state: CardState
  program: Program
  businessName: string
  bookingUrl: string | null
  reviewUrl?: string | null
  cardUrl: string
  anniversaryYears?: number | null
  offer?: { title: string; details: string | null; treat: string | null; bonus_stamps: number; when: string } | null
}

export function messageDetails(x: ComposeInput): MessageDetails {
  const booking = x.bookingUrl && /^https:\/\/[^\s"<>]+$/.test(x.bookingUrl) ? x.bookingUrl : ''
  return {
    first: x.customerName.trim().split(/\s+/)[0] ?? '',
    business: x.businessName,
    since_visit: x.visited ? timeSince(x.days) : '',
    since_joined: x.visited ? '' : timeSince(x.days),
    usual: x.usual?.trim() ? midSentence(x.usual.trim()) : '',
    stamps: x.state.stamps > 0 ? `${x.state.stamps} stamp${x.state.stamps === 1 ? '' : 's'}` : '',
    progress: nextLine(x.program, x.state),
    reward: lowerFirst(x.program.reward_text),
    booking,
    review: x.reviewUrl && /^https:\/\/[^\s"<>]+$/.test(x.reviewUrl) ? x.reviewUrl : '',
    card: x.cardUrl,
    signer: x.program.signer?.trim() || 'the team',
    treat: x.program.birthday_treat ? lowerFirst(x.program.birthday_treat) : '',
    years: x.anniversaryYears && x.anniversaryYears >= 1 ? (x.anniversaryYears === 1 ? 'a year' : `${x.anniversaryYears} years`) : '',
    second_bonus: bonusText(x.program.second_bonus ?? 0),
    offer: x.offer?.title ?? '',
    offer_details: x.offer?.details ?? '',
    offer_treat: x.offer?.treat ? lowerFirst(x.offer.treat) : '',
    offer_bonus: bonusText(x.offer?.bonus_stamps ?? 0),
    ends: x.offer?.when ?? '',
  }
}

const bonusText = (n: number) => (n <= 0 ? '' : n === 1 ? 'an extra stamp' : `${n} extra stamps`)

export function composeOffer(template: string | null, x: ComposeInput): string {
  return fillTemplate(template && template.trim() ? template : OFFER_TEMPLATE, messageDetails(x))
}

export function templateFor(program: Program, kind: MessageKind): string {
  const custom = program[`msg_${kind}` as const]
  return custom && custom.trim() ? custom : DEFAULT_TEMPLATES[kind]
}

export function composeMessage(kind: MessageKind, x: ComposeInput): string {
  return fillTemplate(templateFor(x.program, kind), messageDetails(x))
}

// Opens WhatsApp with the message typed in. Nothing is sent until they press send.
export function whatsappLink(phoneDigits: string, text: string): string {
  return `https://wa.me/${phoneDigits.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
}

// Which message fits someone on the owner's lists, if any.
// Follow-up from 2 to 7 days after a visit; aftercare is for the counter, same day.
export function suggestedKind(days: number, program: Pick<Program, 'rebook_days' | 'lapsed_days'>, visited = true): MessageKind | null {
  if (days >= program.lapsed_days) return 'winback'
  if (days >= program.rebook_days) return 'rebook'
  if (visited && days >= 2 && days <= 7) return 'followup'
  return null
}

// What else we know about the customer that decides which messages fit.
export type KindContext = { visits?: number; birthdayMonth?: boolean; anniversaryDays?: number | null }

// Messages that make sense for this customer: aftercare and follow-up only
// after they have had a visit, birthday only in their birthday month,
// anniversary only near it, second visit only after exactly one. Best fit first.
export function kindsFor(days: number, visited: boolean, program: Pick<Program, 'rebook_days' | 'lapsed_days'>, ctx: KindContext = {}): MessageKind[] {
  const fits = (k: MessageKind) => {
    if (k === 'aftercare' || k === 'followup') return visited
    if (k === 'birthday') return !!ctx.birthdayMonth
    if (k === 'anniversary') return ctx.anniversaryDays !== null && ctx.anniversaryDays !== undefined && ctx.anniversaryDays <= 14
    if (k === 'second') return ctx.visits === 1 && days >= 3
    return true
  }
  const all = MESSAGE_KINDS.filter(fits)
  const best: MessageKind | null =
    visited && days === 0 ? 'aftercare'
      : ctx.birthdayMonth ? 'birthday'
        : fits('anniversary') ? 'anniversary'
          : suggestedKind(days, program, visited) === 'followup' && fits('second') ? 'second'
            : suggestedKind(days, program, visited)
  return best && all.includes(best) ? [best, ...all.filter((k) => k !== best)] : all
}
