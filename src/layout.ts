/**
 * Geometry of the Temple of Atzoatl window.
 *
 * All positions are written in "reference" coordinates: pixels of a 2000x1125
 * screenshot of the temple window. `Layout` maps them to the real frame using
 * two text anchors found by OCR (the window title and the "N Incursions
 * Remaining" line), so any resolution or UI scale works.
 */

export const REF_W = 2000
export const REF_H = 1125
/** Reference positions of the two anchors (text centres). */
export const REF_TITLE: [number, number] = [1000, 82]
export const REF_REMAINING: [number, number] = [1000, 827]

export const BOX_W = 177
export const BOX_H = 86

export const SLOT_COUNT = 13
export const APEX = 0
export const ENTRANCE = 11

export type Edge = [number, number]

/** (column, row) of every room position. Columns are half box widths, so
 *  rooms in neighbouring rows are offset by one column. */
const GRID: [number, number][] = [
  [0, 0], // Apex of Atzoatl
  [-1, 1],
  [1, 1],
  [-2, 2],
  [0, 2],
  [2, 2],
  [-3, 3],
  [-1, 3],
  [1, 3],
  [3, 3],
  [-2, 4],
  [0, 4], // Entrance (drawn a bit lower than its row)
  [2, 4],
]

/** Reference-coordinate centre of a room box. */
export function slotCenter(i: number): [number, number] {
  const [c, r] = GRID[i]
  const x = 1000 + 110.25 * c
  const y = i === ENTRANCE ? 743 : 285.5 + 108.9 * r
  return [x, y]
}

/** Rooms can connect to their diagonal neighbours and to the next room in the same row. */
export function adjacent(a: number, b: number): boolean {
  const dc = Math.abs(GRID[a][0] - GRID[b][0])
  const dr = Math.abs(GRID[a][1] - GRID[b][1])
  return (dc === 1 && dr === 1) || (dc === 2 && dr === 0)
}

export function sameRow(a: number, b: number): boolean {
  return GRID[a][1] === GRID[b][1]
}

export function edges(): Edge[] {
  const v: Edge[] = []
  for (let a = 0; a < SLOT_COUNT; a++) for (let b = a + 1; b < SLOT_COUNT; b++) if (adjacent(a, b)) v.push([a, b])
  return v
}

export class Layout {
  constructor(
    /** Frame x of reference x = 1000. */
    readonly cx: number,
    /** Frame y of reference y = 0. */
    readonly top: number,
    /** Frame pixels per reference pixel. */
    readonly s: number,
  ) {}

  static fromAnchors(title: [number, number] | null, remaining: [number, number] | null, w: number, h: number): Layout {
    if (title && remaining && remaining[1] - title[1] > 50) {
      const s = (remaining[1] - title[1]) / (REF_REMAINING[1] - REF_TITLE[1])
      return new Layout((title[0] + remaining[0]) / 2, title[1] - s * REF_TITLE[1], s)
    }
    const s = h / REF_H
    if (remaining) return new Layout(remaining[0], remaining[1] - s * REF_REMAINING[1], s)
    if (title) return new Layout(title[0], title[1] - s * REF_TITLE[1], s)
    return new Layout(w / 2, 0, s)
  }

  toScreen(rx: number, ry: number): [number, number] {
    return [this.cx + this.s * (rx - REF_W / 2), this.top + this.s * ry]
  }

  toRef(x: number, y: number): [number, number] {
    return [(x - this.cx) / this.s + REF_W / 2, (y - this.top) / this.s]
  }

  /** Frame rectangle [x, y, w, h] of a room box. */
  slotRect(i: number): [number, number, number, number] {
    const [cx, cy] = slotCenter(i)
    const [x, y] = this.toScreen(cx - BOX_W / 2, cy - BOX_H / 2)
    return [Math.round(x), Math.round(y), Math.round(BOX_W * this.s), Math.round(BOX_H * this.s)]
  }
}
