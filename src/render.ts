/** Draws prims as one SVG (used by the annotation overlay and the test harness). */

import type { Prim } from './prims'

const BG = '#101014'
const BORDER = '#C8A060'
const LABEL = '#9AA0A8'
const FONT = "'Segoe UI', system-ui, sans-serif"

/** Width of `text` at `size` px, bold. */
export type Measure = (text: string, size: number) => number

/** Rough bold Segoe UI width, for when no canvas is available. */
export const estimateWidth: Measure = (text, size) => [...text].length * size * 0.6

/** A canvas-backed measure for the browser. */
export function canvasMeasure(): Measure {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return estimateWidth
  return (text, size) => {
    ctx.font = `bold ${size}px ${FONT}`
    return ctx.measureText(text).width
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const r = (v: number) => Math.round(v * 10) / 10

function box(x: number, y: number, w: number, h: number): string {
  return `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" fill="${BG}" fill-opacity="0.94" stroke="${BORDER}" stroke-width="2"/>`
}

function arrow(x1: number, y1: number, x2: number, y2: number, color: string, width: number): string {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.max(1, Math.hypot(dx, dy))
  const ux = dx / len
  const uy = dy / len
  const head = Math.min(width * 3, len * 0.6)
  const half = head * 0.7
  const bx = x2 - ux * head
  const by = y2 - uy * head
  return (
    `<line x1="${r(x1)}" y1="${r(y1)}" x2="${r(bx)}" y2="${r(by)}" stroke="${color}" stroke-width="${width}"/>` +
    `<polygon fill="${color}" points="${r(x2)},${r(y2)} ${r(bx - uy * half)},${r(by + ux * half)} ${r(bx + uy * half)},${r(by - ux * half)}"/>`
  )
}

/** SVG markup covering a `w` x `h` frame (captured-frame pixels). */
export function renderSvg(prims: Prim[], w: number, h: number, measure: Measure = estimateWidth): string {
  const out: string[] = []
  for (const p of prims) {
    switch (p.type) {
      case 'rect':
        out.push(`<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="none" stroke="${p.color}" stroke-width="${p.width}"/>`)
        break
      case 'arrow':
        out.push(arrow(p.x1, p.y1, p.x2, p.y2, p.color, p.width))
        break
      case 'text': {
        // Text on an opaque box, so the box hides what is behind it.
        const pad = p.size / 2
        const lineH = p.size * 1.25
        const tw = Math.max(0, ...p.lines.map(([t]) => measure(t, p.size)))
        const bw = tw + 2 * pad
        const bh = lineH * p.lines.length + 2 * pad - p.size / 4
        const bx = Math.max(0, Math.min(p.x, w - bw - 4))
        const by = Math.max(0, Math.min(p.y, h - bh - 4))
        out.push(box(bx, by, bw, bh))
        p.lines.forEach(([t, color], i) => {
          out.push(
            `<text x="${r(bx + pad)}" y="${r(by + pad + i * lineH)}" dominant-baseline="hanging" fill="${color}" font-size="${p.size}">${esc(t)}</text>`,
          )
        })
        break
      }
      case 'badge': {
        const px = (v: number) => Math.round(v * p.s)
        const titleSize = px(38)
        const capSize = px(22)
        const titleW = p.title.reduce((sum, [t]) => sum + measure(t, titleSize), 0)
        const capW = measure(p.caption[0], capSize)
        const bw = Math.max(Math.max(titleW, capW) + px(30), px(190))
        const bh = px(262)
        const bx = Math.max(0, w - p.margin - bw)
        const cx = bx + bw / 2
        out.push(box(bx, p.y, bw, bh))
        // Labelled dividers, a label centred on the line: line, LABEL, line.
        // SELECTION heads the architect, DOOR the arrow below.
        const labelSize = px(16)
        const divider = (dy: number, label: string) => {
          // Half the label plus a gap; letter-spacing (1px a letter) is added since measure() ignores it.
          const half = (measure(label, labelSize) * 1.1 + label.length) / 2 + px(10)
          const line = (x1: number, x2: number) =>
            `<line x1="${r(x1)}" y1="${r(dy)}" x2="${r(x2)}" y2="${r(dy)}" stroke="${BORDER}" stroke-opacity="0.6" stroke-width="${Math.max(1, px(2))}"/>`
          out.push(
            line(bx + px(14), cx - half),
            `<text x="${r(cx)}" y="${r(dy)}" text-anchor="middle" dominant-baseline="central" fill="${LABEL}" font-size="${labelSize}" letter-spacing="1">${label}</text>`,
            line(cx + half, bx + bw - px(14)),
          )
        }
        divider(p.y + px(18), 'SELECTION')
        const spans = p.title.map(([t, color]) => `<tspan fill="${color}">${esc(t)}</tspan>`).join('')
        out.push(
          `<text x="${r(cx)}" y="${r(p.y + px(32))}" text-anchor="middle" dominant-baseline="hanging" font-size="${titleSize}" xml:space="preserve">${spans}</text>`,
        )
        divider(p.y + px(90), 'DOOR')
        out.push(
          `<text x="${r(cx)}" y="${r(p.y + px(226))}" text-anchor="middle" dominant-baseline="hanging" fill="${p.caption[1]}" font-size="${capSize}">${esc(p.caption[0])}</text>`,
        )
        const ccy = p.y + px(162)
        if (p.arrows.length === 1) {
          const [ux, uy] = p.arrows[0]
          const half = 38 * p.s
          out.push(arrow(cx - ux * half, ccy - uy * half, cx + ux * half, ccy + uy * half, p.caption[1], px(10)))
        } else if (p.arrows.length > 1) {
          // Several doors: one arrow each from a shared hub, like a compass.
          const from = 14 * p.s
          const to = 56 * p.s
          for (const [ux, uy] of p.arrows) {
            out.push(arrow(cx + ux * from, ccy + uy * from, cx + ux * to, ccy + uy * to, p.caption[1], px(6)))
          }
          out.push(`<circle cx="${r(cx)}" cy="${r(ccy)}" r="${r(px(6))}" fill="${p.caption[1]}"/>`)
        }
        break
      }
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ` +
    `font-family="${FONT}" font-weight="bold">${out.join('')}</svg>`
  )
}
