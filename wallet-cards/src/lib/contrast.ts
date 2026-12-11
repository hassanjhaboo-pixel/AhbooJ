// Can people read the card? WCAG contrast between two hex colours.
// Pure, no imports: used on the server to refuse bad colours and in the
// browser to show the check while the owner picks them.

export const MIN_CONTRAST = 4.5 // WCAG AA for normal-size text; card labels are 12px

const HEX = /^#[0-9a-fA-F]{6}$/
export const isHex = (c: string) => HEX.test(c)

function channel(v: number): number {
  const s = v / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

// 1 (same colour) up to 21 (black on white), rounded down to one decimal
// so a colour shown as 4.5 really does pass.
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return Math.floor(((hi + 0.05) / (lo + 0.05)) * 10) / 10
}

// The card shows text and labels on the card colour. Both must be readable.
export function cardColourProblem(bg: string, fg: string, label: string): string | null {
  if (![bg, fg, label].every(isHex)) return 'Pick the three card colours.'
  const text = contrast(fg, bg)
  if (text < MIN_CONTRAST) return `The text colour is too faint on the card colour (${text}:1). It needs ${MIN_CONTRAST}:1 or more.`
  const lab = contrast(label, bg)
  if (lab < MIN_CONTRAST) return `The label colour is too faint on the card colour (${lab}:1). It needs ${MIN_CONTRAST}:1 or more.`
  return null
}
