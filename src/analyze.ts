/** Reads a capture of the Temple of Atzoatl window and decides what to do. */

import {

  type Choice,
  type ColoredText,
  choiceTitle,
  CYAN,
  decide,
  GRAY,
  GREEN,
  type Outlook,
  parseChoice,
  parseRemaining,
  outcome,
  reachT3,
  RED,
  targetName,
  titleParts,
  type Verdict,
  WHITE,
  YELLOW,
} from './decide'
import { BRIGHT_INK, crop, TITLE_INK, type Ink, MAP_INK, ocrPrep, PANEL_INK, pixel, resize, type Rgb, type RgbaImage } from './image'
import { adjacent, APEX, BOX_H, BOX_W, type Edge, edges, ENTRANCE, Layout, sameRow, SLOT_COUNT, slotCenter } from './layout'
import type { Ocr, OcrLine, Layout as OcrLayout, Rect } from './ocr'
import { backup as backupDoor, plan, reachable } from './plan'
import type { Prim } from './prims'
import { type Config, findRoom, isWanted, levenshtein, normalize, type Room, upgradeStep } from './rooms'

/** Text bands of the incursion panel, in reference-frame px [x0, y0, x1, y1]:
 *  room title, right architect, left architect. */
const PANEL_BANDS: [number, number, number, number][] = [
  [1222, 72, 1728, 112],
  [1440, 108, 1728, 200],
  [1222, 276, 1460, 372],
]


export interface Analysis {
  prims: Prim[]
  log: string[]
}

const center = (r: Rect): [number, number] => [r[0] + r[2] / 2, r[1] + r[3] / 2]

/** OCR of a frame rectangle, upscaled by `k`. Returned rects are in frame px. */
async function ocrFrame(img: RgbaImage, ocr: Ocr, r: Rect, k: number, ink: Ink = BRIGHT_INK, layout: OcrLayout = 'sparse'): Promise<OcrLine[]> {
  const x0 = Math.max(0, Math.floor(r[0]))
  const y0 = Math.max(0, Math.floor(r[1]))
  const x1 = Math.min(img.width, Math.floor(r[0] + r[2]))
  const y1 = Math.min(img.height, Math.floor(r[1] + r[3]))
  if (x1 <= x0 + 10 || y1 <= y0 + 10) return []
  const sw = x1 - x0
  const sh = y1 - y0
  const bw = Math.min(9000, Math.max(1, Math.round(sw * k)))
  const bh = Math.min(9000, Math.max(1, Math.round(sh * k)))
  let part = crop(img, x0, y0, sw, sh)
  if (bw !== sw || bh !== sh) part = resize(part, bw, bh)
  const fx = sw / bw
  const fy = sh / bh
  const map = (rc: Rect): Rect => [x0 + rc[0] * fx, y0 + rc[1] * fy, rc[2] * fx, rc[3] * fy]
  const lines = await ocr(ocrPrep(part, ink), layout)
  return lines.map((l) => ({ text: l.text, rect: map(l.rect), words: l.words.map((w) => ({ text: w.text, rect: map(w.rect) })) }))
}

/** OCR of a reference-coordinate region [x0, y0, x1, y1], upscaled to `k`
 *  image pixels per reference pixel. Returned rects are in reference coordinates. */
async function ocrRegion(
  img: RgbaImage,
  ocr: Ocr,
  lay: Layout,
  r: [number, number, number, number],
  k: number,
  ink: Ink = BRIGHT_INK,
  layout: OcrLayout = 'sparse',
) {
  const [x0, y0] = lay.toScreen(r[0], r[1])
  const [x1, y1] = lay.toScreen(r[2], r[3])
  const lines = await ocrFrame(img, ocr, [x0, y0, x1 - x0, y1 - y0], k / lay.s, ink, layout)
  const toRef = (rc: Rect): Rect => {
    const [ax, ay] = lay.toRef(rc[0], rc[1])
    return [ax, ay, rc[2] / lay.s, rc[3] / lay.s]
  }
  return lines.map((l) => ({ text: l.text, rect: toRef(l.rect), words: l.words.map((w) => ({ text: w.text, rect: toRef(w.rect) })) }))
}

/** The bright cream edge colour of a connection bar. */
const cream = (p: Rgb) => p[0] >= 185 && p[1] >= 150 && p[2] >= 95 && p[0] >= p[2] + 30
const luma = (p: Rgb) => 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]

/** A connection bar is two cream edge lines about 14 px apart with dark
 *  background on both outer sides. Scans across the bar at a reference point. */
function barAt(img: RgbaImage, lay: Layout, rx: number, ry: number, verticalScan: boolean): boolean {
  const [sx, sy] = lay.toScreen(rx, ry)
  const n = Math.ceil(16 * lay.s)
  let left = false
  let right = false
  let endL = 255
  let endR = 255
  for (let k = -n; k <= n; k++) {
    const p = verticalScan ? pixel(img, sx, sy + k) : pixel(img, sx + k, sy)
    if (!p) return false
    const kr = k / lay.s
    if (cream(p)) {
      if (kr >= -13 && kr <= -2) left = true
      if (kr >= 2 && kr <= 13) right = true
    }
    if (kr <= -14) endL = Math.min(endL, luma(p))
    if (kr >= 14) endR = Math.min(endR, luma(p))
  }
  return left && right && endL < 100 && endR < 100
}

function connected(img: RgbaImage, lay: Layout, a: number, b: number): boolean {
  const [ax, ay] = slotCenter(a)
  const [bx, by] = slotCenter(b)
  const vertical = sameRow(a, b)
  return [0.42, 0.5, 0.58].some((t) => barAt(img, lay, ax + (bx - ax) * t, ay + (by - ay) * t, vertical))
}

/** Share of gold pixels just outside a room box; the selected room has a thick gold frame. */
function highlightScore(img: RgbaImage, lay: Layout, i: number): number {
  const [cx, cy] = slotCenter(i)
  const hw = BOX_W / 2 + 8
  const hh = BOX_H / 2 + 8
  const m = 4
  const pts: [number, number][] = []
  for (let x = -hw; x <= hw; x += m) pts.push([cx + x, cy - hh], [cx + x, cy + hh])
  for (let y = -hh; y <= hh; y += m) pts.push([cx - hw, cy + y], [cx + hw, cy + y])
  let gold = 0
  for (const [x, y] of pts) {
    const p = pixel(img, ...lay.toScreen(x, y))
    if (p && p[0] > 120 && p[1] > 70 && p[2] < 110 && p[0] - p[2] > 60) gold++
  }
  return gold / pts.length
}

/** Groups panel text lines into labels (lines stacked closely on top of each other). */
function clusters(lines: OcrLine[]): [string, Rect][] {
  const sorted = [...lines].sort((a, b) => a.rect[1] - b.rect[1])
  const out: [string, Rect][] = []
  for (const l of sorted) {
    const r = l.rect
    let found: [string, Rect] | undefined
    for (let i = out.length - 1; i >= 0; i--) {
      const c = out[i][1]
      const gap = r[1] - (c[1] + c[3])
      const overlap = r[0] < c[0] + c[2] + 20 && c[0] < r[0] + r[2] + 20
      if (gap < r[3] * 0.9 && gap > -r[3] && overlap) {
        found = out[i]
        break
      }
    }
    if (found) {
      const c = found[1]
      found[0] += ' ' + l.text
      const x0 = Math.min(c[0], r[0])
      const y0 = Math.min(c[1], r[1])
      const x1 = Math.max(c[0] + c[2], r[0] + r[2])
      const y1 = Math.max(c[1] + c[3], r[1] + r[3])
      found[1] = [x0, y0, x1 - x0, y1 - y0]
    } else out.push([l.text, r])
  }
  return out
}

export async function analyze(img: RgbaImage, ocr: Ocr, cfg: Config): Promise<Analysis> {
  const log: string[] = []
  const prims: Prim[] = []

  // 1. Is this the temple window? Find the two anchors in the middle column:
  // the title near the top and "N Incursions Remaining" below the map.
  const up = Math.max(1, 1125 / img.height)
  const W = img.width
  const H = img.height
  // The UI scales with the window height and is centred horizontally.
  // "N Incursions Remaining" alone places the layout (the UI scales with the
  // window height); the title, a slower read, is only needed without it.
  const remainingLines = await ocrFrame(img, ocr, [W / 2 - 0.25 * H, 0.69 * H, 0.5 * H, 0.09 * H], up)
  let title: [number, number] | null = null
  let remaining: [number, number] | null = null
  let remainingCount: number | null = null
  for (const l of remainingLines) {
    if (!remaining && /remainin|rema1ning/.test(normalize(l.text))) {
      remaining = center(l.rect)
      remainingCount = parseRemaining(l.text)
    }
  }
  const titleLines = remaining ? [] : await ocrFrame(img, ocr, [W / 2 - 0.13 * H, 0.055 * H, 0.26 * H, 0.04 * H], 2.5 * up, TITLE_INK)
  for (const l of titleLines) {
    // Centre of "TEMPLE OF ATZOATL" only, ignoring junk read beside the plate.
    const first = l.words.find((w) => levenshtein(normalize(w.text), 'temple') <= 2)
    const last = l.words.find((w) => levenshtein(normalize(w.text), 'atzoatl') <= 2)
    if (!title && first && last) {
      const x0 = first.rect[0]
      const x1 = last.rect[0] + last.rect[2]
      title = [(x0 + x1) / 2, (center(first.rect)[1] + center(last.rect)[1]) / 2]
    }
  }
  log.push(`anchors: title=${JSON.stringify(title)} remaining=${JSON.stringify(remaining)}`)
  if (!title && !remaining) {
    prims.push(badge(Layout.fromAnchors(null, null, W, H), [['?', RED]], [], false, ['Temple not found', RED]))
    log.push('not the temple screen')
    return { prims, log }
  }
  const lay = Layout.fromAnchors(title, remaining, W, H)
  log.push(`layout: cx=${lay.cx.toFixed(1)} top=${lay.top.toFixed(1)} s=${lay.s.toFixed(4)}`)

  // 2. Room names on the map: OCR each box's name (lower part, below the tier
  // numeral, inside the frame: the selected room's bright frame would wash out the text).
  // The incursion panel (step 4) is read alongside: it is the slowest call,
  // so it is queued first.
  // The "(Kill to ...)" lines are light grey and the room title teal; the
  // 'teal' ink keeps both and drops the gold architect names and artwork.
  // Only three bands of the panel hold text: the room title on top, the right
  // architect top right and the left architect bottom left. The room drawing
  // in the middle is skipped: it is most of the area and only yields junk.
  const panelRead = Promise.all(
    PANEL_BANDS.map((band) => ocrRegion(img, ocr, lay, band, 3, PANEL_INK)),
  ).then((bands) => bands.flat())
  const slotLines = await Promise.all(
    Array.from({ length: SLOT_COUNT }, (_, i) => {
      const [cx, cy] = slotCenter(i)
      return ocrRegion(img, ocr, lay, [cx - BOX_W / 2 + 2, cy - 4, cx + BOX_W / 2 - 2, cy + BOX_H / 2 - 3], 3, MAP_INK, 'block')
    }),
  )
  const slotText = slotLines.map((lines) => lines.map((l) => l.text).join(' '))
  const slotRoom: (Room | null)[] = slotText.map((t) => findRoom(t))
  const display = (i: number, room: (Room | null)[]) => room[i]?.name ?? (slotText[i] || '?')

  // 3. Current room (gold frame) and existing connections.
  const scores = Array.from({ length: SLOT_COUNT }, (_, i) => highlightScore(img, lay, i))
  let best = 0
  scores.forEach((s, i) => {
    if (s >= scores[best]) best = i
  })
  let current: number | null = scores[best] >= 0.12 ? best : null
  const conn: Edge[] = edges().filter(([a, b]) => connected(img, lay, a, b))

  // 4. The incursion panel: room title and the two architects.
  const panel = await panelRead
  const choices: Choice[] = []
  const choiceX: number[] = []
  let panelTitle: Room | null = null
  for (const [text, rect] of clusters(panel)) {
    log.push(`panel: ${JSON.stringify(text)} @${rect.map(Math.round).join(",")}`)
    const c = parseChoice(text)
    if (c) {
      choices.push(c)
      choiceX.push(center(rect)[0])
    } else if (!panelTitle) panelTitle = findRoom(text)
  }
  // Left or right architect: with two, the one further right is the right one;
  // with one, compare against the middle of the panel.
  const mid = choiceX.length === 2 ? (choiceX[0] + choiceX[1]) / 2 : (1222 + 1728) / 2
  choices.forEach((c, i) => (c.right = choiceX[i] > mid))
  if (current === null && panelTitle) {
    const idx = slotRoom.findIndex((r) => r?.name === panelTitle!.name)
    current = idx >= 0 ? idx : null
  }
  const curRoom = (current !== null ? slotRoom[current] : null) ?? panelTitle

  for (let i = 0; i < SLOT_COUNT; i++) {
    log.push(`slot ${String(i).padStart(2)}: ${display(i, slotRoom).padEnd(28)} ocr=${JSON.stringify(slotText[i])} gold=${scores[i].toFixed(2)}`)
  }
  log.push(`connections: ${conn.map(([a, b]) => `${display(a, slotRoom)}-${display(b, slotRoom)}`).join(', ')}`)
  log.push(`current: ${current} (${curRoom?.name ?? 'null'})`)
  for (const c of choices) log.push(`choice: ${c.architect} ${choiceTitle(c)} -> ${targetName(c)}`)

  // 5. Which architect to kill.
  // The count includes the incursion about to run. Unread: assume a mid-temple 6.
  const left = Math.max(0, (remainingCount ?? 6) - 1)
  const eligible = slotRoom.filter((r, i) => i !== ENTRANCE && i !== APEX && (!r || r.tier < 3)).length
  const outlook: Outlook = { left, eligible }
  log.push(`outlook: remaining=${remainingCount} left=${left} eligible=${eligible}`)
  const verdict = decide(curRoom, choices, outlook, cfg)

  // The room the current position will hold after following the advice.
  const after = slotRoom.slice()
  if (current !== null && (verdict.type === 'kill' || verdict.type === 'reroll')) after[current] = outcome(verdict.choice, curRoom, cfg)

  // 6. Doors: every wanted room, the Apex and the current room must connect to
  // the Entrance. The current room is included even when it is not S tier: its
  // doors can only be opened now, and it may become wanted later.
  const terminals = [APEX, ...after.flatMap((r, i) => (isWanted(r, cfg) ? [i] : []))]
  if (current !== null && !terminals.includes(current)) terminals.push(current)
  const reach = reachable(conn, ENTRANCE)
  const missing = plan(conn, ENTRANCE, terminals, current)
  const doorsNow = missing.filter(([a, b]) => a === current || b === current)
  const unlinked = terminals.filter((t) => !reach[t])
  // The main route leaves the current room for later: offer a door from here
  // as a second route, so linking it does not depend on one future incursion.
  const backup = current !== null && doorsNow.length === 0 ? backupDoor(conn, ENTRANCE, current) : null
  log.push(`plan: ${missing.map(([a, b]) => `${display(a, after)}-${display(b, after)}`).join(', ')}`)
  // Neighbours cut off from the Entrance even after the planned doors: a door
  // from here is the only sure way to reach them in the temple, and doors
  // from this room can only be opened during this incursion.
  const reachAfter = reachable([...conn, ...missing], ENTRANCE)
  const cutOff: Edge[] =
    current !== null
      ? Array.from({ length: SLOT_COUNT }, (_, n) => n).filter((n) => adjacent(current!, n) && !reachAfter[n]).map((n): Edge => [current!, n])
      : []
  if (cutOff.length) log.push(`cut off: ${cutOff.map(([, n]) => display(n, after)).join(', ')}`)

  // 7. What the advice means, for the log (the overlay only shows the badge).
  const fromCurrent = ([a, b]: Edge): Edge => (b === current ? [b, a] : [a, b])
  if (verdict.type === 'kill' || verdict.type === 'reroll') {
    const c = verdict.choice
    const res = outcome(c, curRoom, cfg)
    const t3 = isWanted(res, cfg) ? `, T3 chance ${(reachT3(res.tier, outlook, upgradeStep(cfg)) * 100).toFixed(0)}%` : ''
    const really = res && res !== c.target ? ` (really ${res.name}: Power Struggle)` : ''
    log.push(`verdict: ${verdict.type} ${c.architect} ${choiceTitle(c)} -> ${targetName(c)}${really}${t3}`)
  } else log.push(`verdict: ${verdict.type}`)
  for (const e of doorsNow) {
    const [a, b] = fromCurrent(e)
    log.push(`door now: ${display(a, after)} -> ${display(b, after)}`)
  }
  if (backup) log.push(`backup door: ${fromCurrent(backup.door).map((i) => display(i, after)).join(' -> ')}`)
  log.push(`unlinked: ${unlinked.map((t) => display(t, after)).join(', ')}`)

  // 8. Badge at the right edge: which architect (left or right one in the
  // panel, and whether it upgrades or changes) and, under it, which way the
  // door to open leaves this room.
  const badgeTitle = verdictTitle(verdict)
  const doors = [...doorsNow.map(fromCurrent), ...cutOff]
  // A backup route still matters next to cut-off doors: those lead away from
  // the Entrance. BACKUP is only spelled out when it is the one door.
  let isBackup = false
  if (backup) {
    const b = fromCurrent(backup.door)
    if (!doors.some((d) => d[1] === b[1])) doors.push(b)
    isBackup = doors.length === 1
  }
  prims.push(badge(lay, badgeTitle, current !== null ? doors : null, isBackup))

  return { prims, log }
}

function verdictTitle(v: Verdict): ColoredText[] {
  switch (v.type) {
    case 'kill':
    case 'reroll':
      return titleParts(v.choice)
    case 'killNone':
      return [['KILL NONE', YELLOW]]
    case 'doesntMatter':
      return [['EITHER', GRAY]]
    case 'unread':
      return [['?', RED]]
  }
}

/** Unit direction from room `a` to room `b` on the map, and its name. */
export function doorDir(a: number, b: number): { dir: [number, number]; name: string } {
  const [ax, ay] = slotCenter(a)
  const [bx, by] = slotCenter(b)
  const dx = bx - ax
  const dy = by - ay
  const len = Math.max(1, Math.hypot(dx, dy))
  let name: string
  if (Math.abs(dy) < 0.4 * Math.abs(dx)) name = dx < 0 ? 'LEFT' : 'RIGHT'
  else if (Math.abs(dx) < 0.4 * Math.abs(dy)) name = dy < 0 ? 'UP' : 'DOWN'
  else name = `${dy < 0 ? 'UP' : 'DOWN'} ${dx < 0 ? 'LEFT' : 'RIGHT'}`
  return { dir: [dx / len, dy / len], name }
}

/** The verdict and door-direction badge at the right edge of the screen.
 *  `doors` is null when the current room is unknown. */
function badge(lay: Layout, title: ColoredText[], doors: Edge[] | null, backup: boolean, override?: ColoredText): Prim {
  // Below the quest tracker, above the mana numbers.
  const [, y] = lay.toScreen(0, 610)
  let caption: ColoredText
  if (override) caption = override
  else if (!doors) caption = ['Room not found', RED]
  else if (!doors.length) caption = ['No door', GRAY]
  else {
    const names = doors.map(([a, b]) => doorDir(a, b).name).join(' + ')
    caption = [backup ? `BACKUP: ${names}` : names, CYAN]
  }
  return {
    type: 'badge',
    y: Math.trunc(y),
    margin: Math.round(8 * lay.s),
    s: lay.s,
    title,
    arrows: (doors ?? []).map(([a, b]) => doorDir(a, b).dir),
    caption,
  }
}
