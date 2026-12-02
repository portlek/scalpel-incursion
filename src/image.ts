/** Minimal RGBA image helpers (no canvas, so they also run under Node for tests). */

export interface RgbaImage {
  width: number
  height: number
  /** RGBA, row-major, length === width * height * 4. */
  data: Uint8ClampedArray | Uint8Array
}

export type Rgb = [number, number, number]

export function pixel(img: RgbaImage, x: number, y: number): Rgb | null {
  const xi = Math.round(x)
  const yi = Math.round(y)
  if (xi < 0 || yi < 0 || xi >= img.width || yi >= img.height) return null
  const o = (yi * img.width + xi) * 4
  return [img.data[o], img.data[o + 1], img.data[o + 2]]
}

export function crop(img: RgbaImage, x: number, y: number, w: number, h: number): RgbaImage {
  const out = new Uint8ClampedArray(w * h * 4)
  for (let r = 0; r < h; r++) {
    const src = ((y + r) * img.width + x) * 4
    out.set(img.data.subarray(src, src + w * 4), r * w * 4)
  }
  return { width: w, height: h, data: out }
}

/** Bilinear resize. */
export function resize(img: RgbaImage, w: number, h: number): RgbaImage {
  const out = new Uint8ClampedArray(w * h * 4)
  const fx = img.width / w
  const fy = img.height / h
  for (let y = 0; y < h; y++) {
    const sy = Math.max(0, (y + 0.5) * fy - 0.5)
    const y0 = Math.min(img.height - 1, Math.floor(sy))
    const y1 = Math.min(img.height - 1, y0 + 1)
    const ty = sy - y0
    for (let x = 0; x < w; x++) {
      const sx = Math.max(0, (x + 0.5) * fx - 0.5)
      const x0 = Math.min(img.width - 1, Math.floor(sx))
      const x1 = Math.min(img.width - 1, x0 + 1)
      const tx = sx - x0
      const a = (y0 * img.width + x0) * 4
      const b = (y0 * img.width + x1) * 4
      const c = (y1 * img.width + x0) * 4
      const d = (y1 * img.width + x1) * 4
      const o = (y * w + x) * 4
      for (let k = 0; k < 3; k++) {
        const top = img.data[a + k] * (1 - tx) + img.data[b + k] * tx
        const bot = img.data[c + k] * (1 - tx) + img.data[d + k] * tx
        out[o + k] = top * (1 - ty) + bot * ty
      }
      out[o + 3] = 255
    }
  }
  return { width: w, height: h, data: out }
}

/** Game text is light on a dark, textured background; tesseract reads dark
 *  text on a light page best, so `ocrPrep` stretches and inverts. How to pick text out of the background: `channel` 'max' takes the
 *  brightest channel (white / gold text); 'minGB' takes min(G, B), which keeps
 *  pale teal and grey text and drops red, brown and gold. Values from `lo` to
 *  `hi` are stretched to full contrast. */
export interface Ink {
  channel: 'max' | 'minGB' | 'dark'
  lo: number
  hi: number
  /** Raise `lo`/`hi` to this crop's own background and brightest text, so thin
   *  anti-aliased letters still come out black. */
  adaptive?: boolean
}

export const BRIGHT_INK: Ink = { channel: 'max', lo: 70, hi: 200 }
/** Dark letters on a light plate (the window title): 'dark' is 255 - max. */
export const TITLE_INK: Ink = { channel: 'dark', lo: 100, hi: 190 }
/** Room names on the map. */
export const MAP_INK: Ink = { channel: 'minGB', lo: 50, hi: 110, adaptive: true }
/** The incursion panel: the grey "(Kill to ...)" lines and the teal title. */
export const PANEL_INK: Ink = { channel: 'minGB', lo: 50, hi: 110 }

export function ocrPrep(img: RgbaImage, ink: Ink = BRIGHT_INK): RgbaImage {
  const n = img.width * img.height
  const vals = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const o = i * 4
    const max = Math.max(img.data[o], img.data[o + 1], img.data[o + 2])
    vals[i] = ink.channel === 'minGB' ? Math.min(img.data[o + 1], img.data[o + 2]) : ink.channel === 'dark' ? 255 - max : max
  }
  let { lo, hi } = ink
  if (ink.adaptive) {
    const hist = new Uint32Array(256)
    for (const v of vals) hist[v]++
    const pct = (p: number) => {
      let acc = 0
      for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= p * n) return v
      return 255
    }
    lo = Math.max(lo, pct(0.6) + 8)
    hi = Math.max(lo + 20, Math.min(hi, pct(0.985)))
  }
  const out = new Uint8ClampedArray(n * 4)
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (vals[i] - lo) / (hi - lo)))
    const o = i * 4
    out[o] = out[o + 1] = out[o + 2] = 255 - t * 255
    out[o + 3] = 255
  }
  return { width: img.width, height: img.height, data: out }
}
