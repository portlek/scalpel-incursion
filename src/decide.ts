/** Which architect to kill: parsing the incursion panel and valuing the results. */

import { changeResult, type Config, isWanted, levenshtein, matchRoomPrefix, normalize, priority, type Room, upgradeResult, upgradeStep } from './rooms'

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
    // "to" after the kind; OCR may lose it (read as "10", digits are dropped).
    const next = toks[i + 1]
    if (next === undefined) continue
    const skip = next.length <= 3 && levenshtein(next, 'to') <= 1 ? 2 : 1
    // OCR junk between the words ("sacrificial nn chamber"): no room name
    // has a word shorter than 3 letters except "of".
    const rest = toks.slice(i + skip).filter((t) => t.length >= 3 || t === 'of')
    if (rest.length === 0) continue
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

/** Chance that a room at `tier` still reaches tier 3: it needs enough later
 *  incursions to land on it (each an upgrade of `step` tiers), and each later
 *  incursion lands on it with chance 1 / `eligible`.
 *  P(X >= need) for X ~ Binomial(left, 1/eligible). */
export function reachT3(tier: number, o: Outlook, step = 1): number {
  const need = Math.max(0, Math.ceil((3 - tier) / step))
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

/** The room a choice really leaves behind in place of `current` (see
 *  `upgradeResult` and `changeResult`). */
export function outcome(c: Choice, current: Room | null, cfg: Config): Room | null {
  if (!c.target) return null
  return c.kind === 'upgrade' ? upgradeResult(c.target, cfg) : changeResult(c.target, current, cfg)
}

type Key = number[]
function cmp(a: Key, b: Key): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

/**
 * Ordering of room outcomes, highest first. Which room an incursion lands on
 * is random, so a result's worth is its chance to end at tier 3 (`reachT3`):
 *  1. the first family in the player's order, if it can still reach tier 3
 *     (a higher chance first): it always comes first;
 *  2. a certain tier 3, by the player's order: a sure tier 3 is never traded
 *     for a maybe;
 *  3. a possible tier 3, by chance x worth, where each family in the order is
 *     worth twice the next one;
 *  4. a wanted room that cannot reach tier 3 keeps the tier it ends with: tier
 *     first, the order breaks ties;
 *  5. rooms that are not wanted.
 * The tier breaks the remaining ties, so an upgrade beats a fresh room.
 */
function rank(r: Room | null, o: Outlook, cfg: Config): Key {
  if (!isWanted(r, cfg)) return [0, 0, 0, 0]
  const p = reachT3(r.tier, o, upgradeStep(cfg))
  const prio = priority(r, cfg.order)
  if (p > 0 && r.family === cfg.order[0]) return [4, p, 0, r.tier]
  if (p >= 1) return [3, prio, 0, r.tier]
  if (p > 0) return [2, p * 2 ** prio, 0, r.tier]
  return [1, r.tier, prio, 0]
}

/**
 * Kill the architect whose result is the best wanted room, judged by `rank`;
 * keep the room when no result beats it; if nothing is wanted the choice does
 * not matter. When nothing is wanted and one result upgrades a room that is
 * not wanted, change the room instead (reroll).
 */
export function decide(cur: Room | null, choices: Choice[], o: Outlook, cfg: Config): Verdict {
  const curRank = rank(cur, o, cfg)
  const res = (c: Choice) => outcome(c, cur, cfg)
  const improves = (c: Choice) => isWanted(res(c), cfg) && cmp(rank(res(c), o, cfg), curRank) > 0
  const key = (c: Choice): Key => [improves(c) ? 1 : 0, ...rank(res(c), o, cfg), c.kind === 'upgrade' ? 1 : 0]
  // Like Rust's max_by_key: the last of equal maxima wins.
  let best: Choice | null = null
  for (const c of choices) if (!best || cmp(key(c), key(best)) >= 0) best = c
  if (!best) return { type: 'unread' }
  if (improves(best)) return { type: 'kill', choice: best }
  if (isWanted(cur, cfg)) return { type: 'killNone' }
  const deadEnd = choices.some((c) => c.kind === 'upgrade' && !isWanted(c.target, cfg))
  const change = choices.find((c) => c.kind === 'change')
  return change && deadEnd ? { type: 'reroll', choice: change } : { type: 'doesntMatter' }
}
