/** The annotation overlay: capture the temple window, analyse it, draw the badge. */

import type { GameCapture, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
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

export function mountOverlay(ctx: ScalpelPluginContext, container: HTMLElement): () => void {
  const measure = canvasMeasure()
  const layer = document.createElement('div')
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none'
  container.appendChild(layer)
  let run = 0

  /** Puts frame-px SVG markup over the game window (the SVG's viewBox is the
   *  captured frame; its CSS size is the frame mapped back to game CSS px). */
  const show = (svgMarkup: string, cap: GameCapture) => {
    layer.innerHTML = svgMarkup
    const svg = layer.querySelector('svg')
    if (!svg) return
    svg.setAttribute('width', String(cap.width / cap.scale))
    svg.setAttribute('height', String(cap.height / cap.scale))
    svg.style.cssText = `position:absolute;left:${cap.origin.x}px;top:${cap.origin.y}px`
  }

  /** Placeholder while OCR runs: the same box, grey. */
  const pending = (cap: GameCapture, caption: string) => {
    const s = cap.height / 1125
    const badge: Prim = { type: 'badge', y: Math.round(610 * s), margin: Math.round(8 * s), s, title: [['…', GRAY]], arrows: [], caption: [caption, GRAY] }
    show(renderSvg([badge], cap.width, cap.height, measure), cap)
  }

  const refresh = async () => {
    const id = ++run
    layer.innerHTML = '' // nothing of ours in the capture
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const t0 = performance.now()
    const cap = await ctx.captureGameWindow()
    const tCap = performance.now()
    if (id !== run) return
    if (!cap) return // PoE not focused
    pending(cap, ocrPromise ? 'reading' : 'loading OCR')
    try {
      const [ocr, cfg] = await Promise.all([getOcr(), loadConfig(ctx)])
      const tOcr = performance.now()
      const img: RgbaImage = { width: cap.width, height: cap.height, data: cap.pixels }
      const a = await analyze(img, ocr, cfg)
      const tEnd = performance.now()
      if (id !== run) return
      show(renderSvg(a.prims, cap.width, cap.height, measure), cap)
      const ms = (from: number, to: number) => `${Math.round(to - from)} ms`
      a.log.push(
        `time: capture ${ms(t0, tCap)}, OCR start ${ms(tCap, tOcr)}, analysis ${ms(tOcr, tEnd)} (${WORKERS} workers, ${cap.width}x${cap.height})`,
      )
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
