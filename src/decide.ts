/** Which architect to kill: parsing the incursion panel and valuing the results. */

import { type Config, levenshtein, matchRoomPrefix, normalize, price, priority, type Room } from './rooms'

export const GREEN = '#40FF70'
export const CYAN = '#00E5FF'
export const BLUE = '#3C8CFF'
export const RED = '#FF4040'
export const YELLOW = '#FFD84A'
export const GRAY = '#B8B8B8'
export const WHITE = '#F0F0F0'

export type Kind = 'upgrade' | 'change'

export interface Choice {
  architect: string
  kind: Kind
  target: Room | null
  rawTarget: string
  /** Which side of the incursion panel the architect's text sits on:
   *  true right, false left, null unknown. */
  right: boolean | null
}

export type ColoredText = [string, string]

/** "RIGHT CHANGE", "LEFT UPGRADE", or just the kind if the side is unknown. */
export function choiceTitle(c: Choice): string {
  return titleParts(c)
    .map((p) => p[0])
    .join('')
}

/** The title as coloured parts: LEFT red, RIGHT blue, CHANGE green, UPGRADE yellow. */
export function titleParts(c: Choice): ColoredText[] {
  const parts: ColoredText[] = []
  if (c.right === true) parts.push(['RIGHT ', BLUE])
  if (c.right === false) parts.push(['LEFT ', RED])
  parts.push(c.kind === 'upgrade' ? ['UPGRADE', YELLOW] : ['CHANGE', GREEN])
  return parts
}

export function targetName(c: Choice): string {
  return c.target?.name ?? c.rawTarget
}

export type Verdict =
  | { type: 'kill'; choice: Choice }
  /** Nothing is S tier but one architect only upgrades a non S room: kill the
   *  other one, so the room changes and offers two new results later. */
  | { type: 'reroll'; choice: Choice }
  | { type: 'killNone' }
  | { type: 'doesntMatter' }
  | { type: 'unread' }

function isWord(tok: string, target: string): boolean {
  return levenshtein(tok, target) <= (target.length <= 2 ? 0 : 1)
}

export function parseChoice(text: string): Choice | null {
  const toks = normalize(text).split(' ')
  for (let i = 0; i < toks.length; i++) {
    let kind: Kind
    if (isWord(toks[i], 'upgrade')) kind = 'upgrade'
    else if (isWord(toks[i], 'change')) kind = 'change'
    else continue
    const next = toks[i + 1]
    if (next === undefined || !(next.length <= 3 && levenshtein(next, 'to') <= 1)) continue
    // OCR junk between the words ("sacrificial nn chamber"): no room name
    // has a word shorter than 3 letters except "of".
    const rest = toks.slice(i + 2).filter((t) => t.length >= 3 || t === 'of')
    // "Name, Architect of the X (Kill to ...)": keep the name only.
    let architect = text.split(/[,„‚(]/)[0] ?? ''
    const at = architect.toLowerCase().indexOf(' architect')
    if (at >= 0) architect = architect.slice(0, at)
    return { architect: architect.trim(), kind, target: matchRoomPrefix(rest), rawTarget: rest.join(' '), right: null }
  }
  return null
}

/** "2 INCURSIONS REMAINING" -> 2. OCR may read a 1 as I or l. */
export function parseRemaining(text: string): number | null {
  const first = text.trim().split(/\s+/)[0]
  if (!first) return null
  const digits = [...first].map((c) => ({ I: '1', l: '1', '|': '1', i: '1', O: '0', o: '0' })[c] ?? c).join('')
  return /^\d+$/.test(digits) ? Number(digits) : null
}

/** What is left of the temple after this incursion, for valuing rooms. */
export interface Outlook {
  /** Incursions left after the current one. */
  left: number
  /** Rooms a future incursion can land on (not Entrance, Apex or tier 3). */
  eligible: number
}

/** Chance that a room at `tier` still reaches tier 3: it needs `3 - tier` more
 *  incursions (each an upgrade), and each later incursion lands on it with
 *  chance 1 / `eligible`. P(X >= need) for X ~ Binomial(left, 1/eligible). */
export function reachT3(tier: number, o: Outlook): number {
  const need = Math.max(0, 3 - tier)
  if (need === 0) return 1
  const n = o.left
  if (need > n) return 0
  const q = 1 / Math.max(1, o.eligible)
  let fewer = 0
  let term = Math.pow(1 - q, n)
  for (let k = 0; k < Math.min(need, n + 1); k++) {
    fewer += term
    term *= (((n - k) / (k + 1)) * q) / Math.max(1 - q, 1e-9)
  }
  return Math.max(0, 1 - fewer)
}

/** Expected chaos value of a room: its tier 3 price times the chance of getting there. */
export function worth(r: Room | null, o: Outlook, cfg: Config): number {
  return r?.sTier ? price(r, cfg.prices) * reachT3(r.tier, o) : 0
}

type Key = number[]
function cmp(a: Key, b: Key): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

/** Ordering of room outcomes: expected value, then S tier, then the family
 *  priority (the user's order; default Cradle > Gems > Corrupting > Sacrificing
 *  > Currency), then tier. */
function rank(r: Room | null, o: Outlook, cfg: Config): Key {
  const w = Math.round(worth(r, o, cfg) * 100)
  return r ? [w, r.sTier ? 1 : 0, priority(r, cfg.order), r.tier] : [w, 0, 0, 0]
}

/**
 * Kill the architect whose result is the best S tier room, judged by `rank`;
 * keep the room when no result beats it; if nothing is S tier the choice does
 * not matter. Among improving results, a family the temple does not have yet
 * (`others`: the rooms in every other position) comes first. When nothing is S
 * tier and one result is a non S upgrade, change the room instead (reroll).
 */
export function decide(cur: Room | null, choices: Choice[], others: Room[], o: Outlook, cfg: Config): Verdict {
  const curRank = rank(cur, o, cfg)
  const improves = (c: Choice) => !!c.target?.sTier && cmp(rank(c.target, o, cfg), curRank) > 0
  const novel = (c: Choice) => !!c.target && !others.some((x) => x.family === c.target!.family)
  const key = (c: Choice): Key => {
    const imp = improves(c) ? 1 : 0
    return [imp, imp && novel(c) ? 1 : 0, ...rank(c.target, o, cfg), c.kind === 'upgrade' ? 1 : 0]
  }
  // Like Rust's max_by_key: the last of equal maxima wins.
  let best: Choice | null = null
  for (const c of choices) if (!best || cmp(key(c), key(best)) >= 0) best = c
  if (!best) return { type: 'unread' }
  if (improves(best)) return { type: 'kill', choice: best }
  if (cur?.sTier) return { type: 'killNone' }
  const deadEnd = choices.some((c) => c.kind === 'upgrade' && !c.target?.sTier)
  const change = choices.find((c) => c.kind === 'change')
  return change && deadEnd ? { type: 'reroll', choice: change } : { type: 'doesntMatter' }
}
