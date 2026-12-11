// Owner pages take the business's own card colour as their accent, so the
// dashboard feels like theirs. Pure: picks readable partners for that colour.
import { contrast, isHex } from './contrast.ts'

const INK = '#17171a'
const WHITE = '#ffffff'

export type Theme = { brand: string; brandInk: string; brandText: string; brandMark: string; brandSoft: string }

export function themeFor(cardColour: string): Theme {
  const brand = isHex(cardColour) ? cardColour.toLowerCase() : '#1f3a32'
  return {
    brand,
    // Text on a brand-coloured fill: white or ink, whichever reads better.
    brandInk: contrast(WHITE, brand) >= contrast(INK, brand) ? WHITE : INK,
    // Brand-coloured text on white needs 4.5:1; otherwise fall back to ink.
    brandText: contrast(brand, WHITE) >= 4.5 ? brand : INK,
    // Bars and dots need 3:1 against white to be seen.
    brandMark: contrast(brand, WHITE) >= 3 ? brand : INK,
    // A light wash of the brand for highlighted areas.
    brandSoft: `color-mix(in srgb, ${brand} 9%, ${WHITE})`,
  }
}

export const themeStyle = (t: Theme) => ({
  ['--brand' as string]: t.brand,
  ['--brand-ink' as string]: t.brandInk,
  ['--brand-text' as string]: t.brandText,
  ['--brand-mark' as string]: t.brandMark,
  ['--brand-soft' as string]: t.brandSoft,
})
