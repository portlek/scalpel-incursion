/** Text recognition with tesseract.js. */

import type Tesseract from 'tesseract.js'
import type { RgbaImage } from './image'

/** [x, y, w, h] */
export type Rect = [number, number, number, number]

export interface OcrWord {
  text: string
  rect: Rect
}

export interface OcrLine {
  text: string
  words: OcrWord[]
  rect: Rect
}

/** Tesseract page segmentation: 'sparse' for scattered labels, 'block' for one
 *  small text block (a room name, maybe on two lines). */
export type Layout = 'sparse' | 'block'

/** Recognises the lines of text in an image; rects are in that image's pixels. */
export type Ocr = (img: RgbaImage, layout?: Layout) => Promise<OcrLine[]>

const PSM: Record<Layout, string> = { sparse: '11', block: '6' }

const rect = (b: Tesseract.Bbox): Rect => [b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0]

/** Wraps a tesseract worker. `encode` turns an image into something the
 *  worker accepts (a canvas in the browser, a PNG buffer under Node). Calls
 *  are serialised, since the page segmentation mode is worker state. */
export function tesseractOcr(
  worker: Tesseract.Worker,
  encode: (img: RgbaImage) => Tesseract.ImageLike | Promise<Tesseract.ImageLike>,
): Ocr {
  let psm = ''
  let queue: Promise<unknown> = Promise.resolve()
  const run = async (img: RgbaImage, layout: Layout): Promise<OcrLine[]> => {
    if (psm !== PSM[layout]) {
      psm = PSM[layout]
      // Crops carry no DPI; without one tesseract guesses (and warns) per call.
      await worker.setParameters({ tessedit_pageseg_mode: psm as Tesseract.PSM, user_defined_dpi: '300' })
    }
    const { data } = await worker.recognize(await encode(img), {}, { blocks: true, text: false })
    const lines: OcrLine[] = []
    for (const block of data.blocks ?? []) {
      for (const para of block.paragraphs) {
        for (const line of para.lines) {
          // No confidence cut: tesseract often scores a correct word 0 on
          // this font. Fuzzy room matching sorts the junk out.
          const words = line.words
            .filter((w) => w.text.trim())
            .map((w) => ({ text: w.text, rect: rect(w.bbox) }))
          if (!words.length) continue
          const x0 = Math.min(...words.map((w) => w.rect[0]))
          const y0 = Math.min(...words.map((w) => w.rect[1]))
          const x1 = Math.max(...words.map((w) => w.rect[0] + w.rect[2]))
          const y1 = Math.max(...words.map((w) => w.rect[1] + w.rect[3]))
          lines.push({ text: words.map((w) => w.text).join(' '), words, rect: [x0, y0, x1 - x0, y1 - y0] })
        }
      }
    }
    return lines
  }
  return (img, layout = 'sparse') => {
    const p = queue.then(() => run(img, layout))
    queue = p.catch(() => undefined)
    return p
  }
}

/** Spreads calls over several OCR engines (each runs one call at a time):
 *  every call goes to the engine with the fewest calls waiting. */
export function ocrPool(engines: Ocr[]): Ocr {
  const load = engines.map(() => 0)
  return async (img, layout) => {
    let i = 0
    for (let j = 1; j < engines.length; j++) if (load[j] < load[i]) i = j
    load[i]++
    try {
      return await engines[i](img, layout)
    } finally {
      load[i]--
    }
  }
}
