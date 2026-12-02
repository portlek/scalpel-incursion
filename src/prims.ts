/** What the overlay draws. Coordinates and sizes are in captured-frame pixels. */

import type { ColoredText } from './decide'

export type Prim =
  | { type: 'rect'; x: number; y: number; w: number; h: number; color: string; width: number }
  /** A line from (x1, y1) with a filled arrowhead at (x2, y2). */
  | { type: 'arrow'; x1: number; y1: number; x2: number; y2: number; color: string; width: number }
  /** A box of text lines with a dark background, top-left at (x, y). */
  | { type: 'text'; x: number; y: number; size: number; lines: ColoredText[] }
  /** A box against the right edge, `margin` from it, top at `y`: a big title
   *  (coloured parts side by side), a compass of arrows (unit directions from
   *  the centre) and a caption. Lengths are reference pixels times `s`. */
  | {
      type: 'badge'
      y: number
      margin: number
      s: number
      title: ColoredText[]
      arrows: [number, number][]
      caption: ColoredText
    }
