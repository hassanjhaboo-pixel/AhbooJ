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
// Any 10-digit number is read as North American (US, Canada, Caribbean), since
// that is what people here type; other countries need their country code.
//
// North American numbers follow fixed rules: the area code and the exchange
// (the first 3 of the local 7) cannot start with 0 or 1. Numbers made of one
// repeated digit, or a straight run like 1234567, are refused as made up.
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '')
  let full: string
  if (digits.length === 7) full = '1868' + digits
  else if (digits.length === 10) full = '1' + digits
  else if (digits.length === 11 && digits.startsWith('1')) full = digits
  else if (digits.length >= 8 && digits.length <= 15 && !digits.startsWith('0') && !digits.startsWith('1')) {
    return looksMadeUp(digits.slice(-7)) ? null : digits   // other countries, with country code
  } else return null

  const area = full.slice(1, 4), exchange = full.slice(4, 7), local = full.slice(4)
  if (!/^[2-9]/.test(area) || !/^[2-9]/.test(exchange)) return null
  if (looksMadeUp(local)) return null
  return full
}

function looksMadeUp(seven: string): boolean {
  if (/^(\d)\1+$/.test(seven)) return true
  return '01234567890'.includes(seven) || '09876543210'.includes(seven)
}
