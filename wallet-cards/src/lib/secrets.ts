// Hashing for passwords, PINs and login tokens. No database access here.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

// scrypt settings: N=16384, r=8, p=1 uses 16 MB per check, which makes guessing
// a stolen hash slow but keeps a login under a tenth of a second.
const N = 16384
const KEYLEN = 32

function scryptAsync(secret: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(secret, salt, KEYLEN, { N, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key))),
  )
}

// Stored as "s1$<salt>$<key>" so the settings can change later without breaking old hashes.
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scryptAsync(secret, salt)
  return `s1$${salt.toString('base64url')}$${key.toString('base64url')}`
}

export async function verifySecret(secret: string, stored: string | null): Promise<boolean> {
  // With no stored hash, still do the work, so a wrong phone number takes as
  // long as a wrong password and the timing does not reveal which accounts exist.
  const parts = (stored ?? '').split('$')
  const valid = parts.length === 3 && parts[0] === 's1'
  const salt = valid ? Buffer.from(parts[1], 'base64url') : randomBytes(16)
  const key = await scryptAsync(secret, salt)
  if (!valid) return false
  const expected = Buffer.from(parts[2], 'base64url')
  return expected.length === key.length && timingSafeEqual(expected, key)
}

// Random tokens for cookies and invite links. Only their SHA-256 goes in the database.
export const newSecretToken = () => randomBytes(32).toString('base64url')
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')

// Compare two strings without leaking where they differ.
export function sameText(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

export const PASSWORD_MIN = 8
export const isValidPin = (pin: string) => /^[0-9]{4,6}$/.test(pin)
