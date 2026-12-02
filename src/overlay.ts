/** The annotation overlay: capture the temple window, analyse it, draw the badge. */

import type { GameCapture, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { pasteInto, readRect } from './capture'
import { grabGameFrame } from './stream'
import { createWorker } from 'tesseract.js'
import { analyze } from './analyze'
import { GRAY } from './decide'
import type { RgbaImage } from './image'
import { type Ocr, ocrPool, tesseractOcr } from './ocr'
import type { Prim } from './prims'
import { canvasMeasure, renderSvg } from './render'
import { loadConfig, STORAGE_LAST_LOG } from './settings'

/** Host APIs newer than the published SDK types (present in Scalpel 1.0.7). */
type HostExtras = { onOverlayVisibility?: (handler: (visible: boolean) => void) => () => void }

let ocrPromise: Promise<Ocr> | null = null

/** Tesseract workers run in parallel; each one reads one image at a time. */
const WORKERS = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1))

/** A small pool of tesseract workers per overlay window, created on first use
 *  (the first run downloads the OCR engine and English data from jsDelivr;
 *  the browser caches them after that). */
function getOcr(): Promise<Ocr> {
  const encode = (img: RgbaImage) => {
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx2d = canvas.getContext('2d')!
    const image = ctx2d.createImageData(img.width, img.height)
    image.data.set(img.data)
    ctx2d.putImageData(image, 0, 0)
    return canvas
  }
  ocrPromise ??= Promise.all(Array.from({ length: WORKERS }, () => createWorker('eng', 1))).then((workers) =>
    ocrPool(workers.map((w) => tesseractOcr(w, encode))),
  )
  ocrPromise.catch(() => (ocrPromise = null))
  return ocrPromise
}

/** Where the frame sits over the game: frame size, frame px per CSS px, and
 *  the frame's top-left in game CSS px. */
type Frame = Pick<GameCapture, 'width' | 'height' | 'scale' | 'origin'>

/** Game size and scale of the last capture, to request only the read area. */
let known: { width: number; height: number; scale: number } | null = null

/** The whole game window as an image. The first capture takes the full frame;
 *  later ones only `readRect` of it (the rest stays black), which keeps the
 *  work on Scalpel's main process, and with it the mouse stall, small. */
async function captureTemple(ctx: ScalpelPluginContext): Promise<{ img: RgbaImage; frame: Frame; captured: string } | null> {
  // Preferred: a frame from a media stream, captured off Scalpel's main process.
  const t = await grabGameFrame()
  if (t) {
    const { img } = t
    return {
      img,
      frame: { width: img.width, height: img.height, scale: t.scale, origin: { x: 0, y: 0 } },
      captured: `stream ${img.width}x${img.height}`,
    }
  }
  if (known) {
    const { width: gw, height: gh, scale } = known
    const w = Math.round(gw * scale)
    const h = Math.round(gh * scale)
    const r = readRect(w, h)
    const cap = await ctx.captureGameWindow({ x: r.x / scale, y: r.y / scale, width: r.width / scale, height: r.height / scale })
    if (!cap) return null
    if (cap.gameSize.width === gw && cap.gameSize.height === gh && cap.scale === scale) {
      const part: RgbaImage = { width: cap.width, height: cap.height, data: cap.pixels }
      const img = pasteInto(w, h, part, Math.round(cap.origin.x * scale), Math.round(cap.origin.y * scale))
      return { img, frame: { width: w, height: h, scale, origin: { x: 0, y: 0 } }, captured: `area ${cap.width}x${cap.height}` }
    }
    // The window changed size: take a full frame again.
  }
  const cap = await ctx.captureGameWindow()
  if (!cap) return null
  known = { width: cap.gameSize.width, height: cap.gameSize.height, scale: cap.scale }
  return { img: { width: cap.width, height: cap.height, data: cap.pixels }, frame: cap, captured: `full ${cap.width}x${cap.height}` }
}

export function mountOverlay(ctx: ScalpelPluginContext, container: HTMLElement): () => void {
  const measure = canvasMeasure()
  const layer = document.createElement('div')
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none'
  container.appendChild(layer)
  let run = 0

  /** Puts frame-px SVG markup over the game window (the SVG's viewBox is the
   *  captured frame; its CSS size is the frame mapped back to game CSS px). */
  const show = (svgMarkup: string, cap: Frame) => {
    layer.innerHTML = svgMarkup
    const svg = layer.querySelector('svg')
    if (!svg) return
    svg.setAttribute('width', String(cap.width / cap.scale))
    svg.setAttribute('height', String(cap.height / cap.scale))
    svg.style.cssText = `position:absolute;left:${cap.origin.x}px;top:${cap.origin.y}px`
  }

  /** Placeholder while OCR runs: the same box, grey. */
  const pending = (cap: Frame, caption: string) => {
    const s = cap.height / 1125
    const badge: Prim = {
      type: 'badge',
      y: Math.round(610 * s),
      margin: Math.round(8 * s),
      s,
      title: [['…', GRAY]],
      arrows: [],
      caption: [caption, GRAY],
    }
    show(renderSvg([badge], cap.width, cap.height, measure), cap)
  }

  const refresh = async () => {
    const id = ++run
    layer.innerHTML = '' // nothing of ours in the capture
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const t0 = performance.now()
    const got = await captureTemple(ctx)
    const tCap = performance.now()
    if (id !== run) return
    if (!got) return // PoE not focused
    const { img, frame: cap, captured } = got
    pending(cap, ocrPromise ? 'reading' : 'loading OCR')
    try {
      const [ocr, cfg] = await Promise.all([getOcr(), loadConfig(ctx)])
      const tOcr = performance.now()
      const a = await analyze(img, ocr, cfg)
      const tEnd = performance.now()
      if (id !== run) return
      show(renderSvg(a.prims, cap.width, cap.height, measure), cap)
      const ms = (from: number, to: number) => `${Math.round(to - from)} ms`
      a.log.push(`time: capture ${ms(t0, tCap)}, OCR start ${ms(tCap, tOcr)}, analysis ${ms(tOcr, tEnd)} (${WORKERS} workers, ${captured})`)
      void ctx.storage.set(STORAGE_LAST_LOG, { at: Date.now(), log: a.log })
    } catch (e) {
      ctx.log('incursion: analysis failed', e)
      if (id === run) layer.innerHTML = ''
    }
  }

  void refresh()
  const off = (ctx as ScalpelPluginContext & HostExtras).onOverlayVisibility?.((visible) => {
    if (visible) void refresh()
    else {
      run++
      layer.innerHTML = ''
    }
  })
  return () => {
    run++
    off?.()
    layer.remove()
  }
}
