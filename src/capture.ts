/** Which part of the game window to capture. Scalpel converts and sends the
 *  captured pixels on its main process, which also runs the mouse hook: a full
 *  1080p frame stalls the cursor for a moment. After the first capture only the
 *  part of the temple window the analysis reads is requested. */

import type { RgbaImage } from './image'
import { REF_H, REF_W } from './layout'

/** The area the analysis reads, in reference px [x0, y0, x1, y1]: the title
 *  and "Incursions Remaining" anchors, the room map, the door bars and the
 *  incursion panel, with a margin. The UI is centred and scales with height. */
export const READ_AREA: [number, number, number, number] = [540, 30, 1760, 900]

/** READ_AREA in frame px for a `w` x `h` frame, clamped to the frame. */
export function readRect(w: number, h: number): { x: number; y: number; width: number; height: number } {
  const s = h / REF_H
  const x0 = Math.max(0, Math.floor(w / 2 + s * (READ_AREA[0] - REF_W / 2)))
  const x1 = Math.min(w, Math.ceil(w / 2 + s * (READ_AREA[2] - REF_W / 2)))
  const y0 = Math.max(0, Math.floor(s * READ_AREA[1]))
  const y1 = Math.min(h, Math.ceil(s * READ_AREA[3]))
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

/** A `w` x `h` image, black except for `part` pasted at (`x`, `y`). */
export function pasteInto(w: number, h: number, part: RgbaImage, x: number, y: number): RgbaImage {
  const data = new Uint8ClampedArray(w * h * 4)
  const cols = Math.max(0, Math.min(part.width, w - x))
  for (let row = 0; row < part.height && y + row < h; row++) {
    if (y + row < 0) continue
    const src = row * part.width * 4
    data.set(part.data.subarray(src, src + cols * 4), ((y + row) * w + x) * 4)
  }
  return { width: w, height: h, data }
}

/** `img` with everything outside READ_AREA blacked out: what a region capture sees. */
export function maskToReadArea(img: RgbaImage): RgbaImage {
  const r = readRect(img.width, img.height)
  const part: RgbaImage = { width: r.width, height: r.height, data: new Uint8ClampedArray(r.width * r.height * 4) }
  for (let row = 0; row < r.height; row++) {
    const src = ((r.y + row) * img.width + r.x) * 4
    part.data.set(img.data.subarray(src, src + r.width * 4), row * r.width * 4)
  }
  return pasteInto(img.width, img.height, part, r.x, r.y)
}
