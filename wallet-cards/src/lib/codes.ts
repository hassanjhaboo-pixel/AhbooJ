// Random codes and phone numbers. No database access here.
import { randomBytes, randomInt } from 'node:crypto'

// Secret part of a customer's card link. 24 random bytes = 32 URL-safe characters,
// far too many to guess.
export function newToken(): string {
  return randomBytes(24).toString('base64url')
}

// No 0/O, 1/I/L: these codes get read aloud and typed in by staff.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

function code(length: number): string {
  let out = ''
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)]
  return out
}

// What the QR code on the card holds. Staff scan it to stamp. It is not the
// card link, so a photo of someone's QR does not open their card.
export const newScanCode = () => code(8)

// Short code a customer shares with friends: /j/<slug>?ref=<code>
export const newReferralCode = () => code(6)

// Trinidad and Tobago numbers come in as 7 digits (local), 10 (868 + local)
// or 11 (1 868 + local). Store them all as 11 digits so one person is one row.
// Other countries' numbers pass through as digits.
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '')
  if (digits.length === 7) return '1868' + digits
  if (digits.length === 10 && digits.startsWith('868')) return '1' + digits
  if (digits.length < 7 || digits.length > 15) return null
  return digits
}
