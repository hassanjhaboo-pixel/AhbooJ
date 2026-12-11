// How a logo is tidied, shared by the browser upload and scripts/logo.ts so
// both give the same result. Pure maths on RGBA pixels: no browser, no database.

export type Box = { x0: number; y0: number; x1: number; y1: number }
export type Found = { bg: [number, number, number, number]; clear: boolean; box: Box; side: number }

// The background is whatever the four corners agree on. With trim on, the box
// is the smallest one holding every pixel that differs from it, and the square
// gets a little breathing room around the mark.
export function findMark(px: ArrayLike<number>, w: number, h: number, trim: boolean): Found {
  const at = (x: number, y: number) => { const o = (y * w + x) * 4; return [px[o], px[o + 1], px[o + 2], px[o + 3]] }
  const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)]
  const bg = [0, 1, 2, 3].map((k) => Math.round(corners.reduce((s, c) => s + c[k], 0) / 4)) as Found['bg']
  const clear = bg[3] < 128

  let box: Box = { x0: 0, y0: 0, x1: w - 1, y1: h - 1 }
  if (trim) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4
        const differs = clear
          ? px[o + 3] > 24
          : Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) > 60
        if (differs) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
      }
    }
    if (x1 >= 0) box = { x0, y0, x1, y1 }
  }
  const side = Math.max(box.x1 - box.x0 + 1, box.y1 - box.y0 + 1) * (trim ? 1.2 : 1)
  return { bg, clear, box, side }
}
