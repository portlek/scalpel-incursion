/** Temple of Atzoatl room names and fuzzy matching of OCR text against them. */

export type Family =
  | 'Currency'
  | 'Gems'
  | 'Corrupting'
  | 'Sacrificing'
  | 'Atziri'
  | 'Strongboxes'
  | 'Weapons'
  | 'Items'
  | 'Maps'
  | 'Jewelry'
  | 'Armour'
  | 'Breach'
  | 'Lightning'
  | 'Mobs Regen'
  | 'Minions'
  | 'Pack Size'
  | 'Fire'
  | 'Traps'
  | 'Poison'
  | 'Life/Quantity'
  | 'Tempests'
  | 'Spirits'
  | 'Explosives'
  | 'Powerup'
  | 'Legion'
  | 'Empty'

export interface Room {
  name: string
  family: Family
  /** 1..3 for real rooms, 0 for the empty placeholder rooms (Cellar, Halls, ...). */
  tier: number
  sTier: boolean
}

/** The S tier families, in the default priority order (highest first:
 *  the most expensive tier 3 temples first). */
export const S_FAMILIES = ['Atziri', 'Gems', 'Corrupting', 'Sacrificing', 'Currency'] as const
export type SFamily = (typeof S_FAMILIES)[number]

/** Families that have rooms (every family except the empty placeholders). */
export type RoomFamily = Exclude<Family, 'Empty'>

/** What the user can change in the plugin tab. */
export interface Config {
  /** Every room family, most wanted first. Advice follows this order. */
  order: RoomFamily[]
  /** How many families at the top of `order` are wanted (treated as S tier:
   *  worth killing for and linked to the Entrance). The rest do not matter. */
  wanted: number
  /** The atlas notable "Power Struggle: Consolidation of Power":
   *  'upgrade' (option 1): killing the non-resident architect upgrades the room
   *    one extra tier, so an upgrade goes tier 1 straight to tier 3;
   *  'change' (option 2): killing the resident architect adds its tier to the
   *    new room, so a change out of a tier 1 room gives a tier 2 room;
   *  'off': neither. */
  powerStruggle: PowerStruggle
}

export type PowerStruggle = 'off' | 'upgrade' | 'change'
export const POWER_STRUGGLE: readonly PowerStruggle[] = ['off', 'upgrade', 'change']

/** True when `r` belongs to one of the wanted families in `cfg`. */
export function isWanted(r: Room | null | undefined, cfg: Config): r is Room {
  if (!r || r.family === 'Empty') return false
  const i = cfg.order.indexOf(r.family)
  return i >= 0 && i < cfg.wanted
}

/** Place of the room's family in the order: higher is preferred. */
export function priority(r: Room, order: readonly RoomFamily[]): number {
  const i = r.family === 'Empty' ? -1 : order.indexOf(r.family)
  return i < 0 ? 0 : order.length - i
}

/** [family, S tier?, [tier 1, tier 2, tier 3]] — names follow
 *  https://www.poewiki.net/wiki/Incursion_room (3.28 renames included). */
const FAMILIES: [Family, boolean, [string, string, string]][] = [
  ['Currency', true, ['Vault', 'Treasury', 'Wealth of the Vaal']],
  ['Gems', true, ["Gemcutter's Workshop", 'Department of Thaumaturgy', "Doryani's Institute"]],
  ['Corrupting', true, ['Corruption Chamber', 'Catalyst of Corruption', 'Locus of Corruption']],
  ['Sacrificing', true, ['Sacrificial Chamber', 'Hall of Offerings', 'Apex of Ascension']],
  ['Strongboxes', false, ['Strongbox Chamber', 'Hall of Locks', 'Court of Sealed Death']],
  ['Weapons', false, ['Sparring Room', 'Arena of Valour', 'Hall of Champions']],
  ['Items', false, ['Storage Room', 'Warehouses', 'Museum of Artefacts']],
  ['Maps', false, ["Surveyor's Study", 'Office of Cartography', 'Atlas of Worlds']],
  ['Jewelry', false, ["Jeweller's Workshop", 'Jewellery Forge', 'Glittering Halls']],
  ['Armour', false, ["Armourer's Workshop", 'Armoury', 'Chamber of Iron']],
  ['Breach', false, ['Anomaly Research Lab', 'Breach Containment Chamber', 'House of the Others']],
  ['Lightning', false, ['Lightning Workshop', 'Grand Reactor', 'Conduit of Lightning']],
  ['Mobs Regen', false, ['Pools of Restoration', 'Sanctum of Vitality', 'Sanctum of Immortality']],
  ['Minions', false, ['Hatchery', 'Automaton Lab', 'Hybridisation Chamber']],
  ['Pack Size', false, ['Guardhouse', 'Barracks', 'Hall of War']],
  ['Fire', false, ['Flame Workshop', 'Royal Forge', 'Crucible of Flame']],
  ['Traps', false, ['Trap Workshop', 'Temple Defense Workshop', 'Defense Research Lab']],
  ['Poison', false, ['Poison Garden', 'Cultivar Chamber', 'Toxic Grove']],
  ['Life/Quantity', false, ['Workshop', 'Engineering Department', 'Factory']],
  ['Tempests', false, ['Tempest Generator', 'Hurricane Engine', 'Storm of Corruption']],
  ['Atziri', true, ['Royal Meeting Room', 'Hall of Lords', 'Cradle of Creation']],
  ['Spirits', false, ['Torment Cells', 'Torture Cages', "Sadist's Den"]],
  ['Explosives', false, ['Explosives Room', 'Demolition Lab', 'Shrine of Unmaking']],
  ['Powerup', false, ['Shrine of Empowerment', 'Sanctum of Unity', 'Temple Nexus']],
  ['Legion', false, ['Hall of Mettle', 'Hall of Heroes', 'Hall of Legends']],
]

/** Default order: the S tier families (most expensive tier 3 first), then the
 *  rest in wiki order. Only the S tier families are wanted by default. */
export const DEFAULT_ORDER: RoomFamily[] = [
  ...S_FAMILIES,
  ...FAMILIES.map(([f]) => f as RoomFamily).filter((f) => !(S_FAMILIES as readonly string[]).includes(f)),
]

export const DEFAULT_CONFIG: Config = { order: [...DEFAULT_ORDER], wanted: S_FAMILIES.length, powerStruggle: 'upgrade' }

/** Tiers one upgrade adds. */
export const upgradeStep = (cfg: Config): number => (cfg.powerStruggle === 'upgrade' ? 2 : 1)

/** The room an upgrade really leaves: the panel names the next tier, but with
 *  the extra-tier atlas passive the room goes one tier further. */
export function upgradeResult(named: Room, cfg: Config): Room {
  if (named.family === 'Empty' || named.tier >= 3 || upgradeStep(cfg) === 1) return named
  return atTier(named, named.tier + upgradeStep(cfg) - 1)
}

/** The room a change really leaves: the panel names the new family's tier 1
 *  room; with option 2 of Power Struggle the killed resident's tier (the
 *  current room's) is added to it. */
export function changeResult(named: Room, current: Room | null, cfg: Config): Room {
  if (cfg.powerStruggle !== 'change' || !current || current.tier < 1 || named.family === 'Empty') return named
  return atTier(named, named.tier + current.tier)
}

/** The room of `r`'s family at `tier` (capped at 3). */
function atTier(r: Room, tier: number): Room {
  if (r.family === 'Empty') return r
  const name = familyRooms(r.family)[Math.min(3, Math.max(1, tier)) - 1]
  return ALL_ROOMS.find((x) => x.name === name) ?? r
}

/** Tier 1, 2 and 3 room names of a family. */
export function familyRooms(f: RoomFamily): [string, string, string] {
  return FAMILIES.find(([x]) => x === f)![2]
}

/** Untiered rooms (no resident architect) plus the two fixed rooms. */
const PLACEHOLDERS = [
  'Antechamber',
  'Apex of Atzoatl',
  'Banquet Hall',
  'Cellar',
  'Chasm',
  'Cloister',
  'Entrance',
  'Halls',
  'Passageways',
  'Pits',
  'Tombs',
  'Tunnels',
]

export const ALL_ROOMS: readonly Room[] = [
  ...FAMILIES.flatMap(([family, sTier, names]) => names.map((name, i) => ({ name, family, tier: i + 1, sTier }))),
  ...PLACEHOLDERS.map((name): Room => ({ name, family: 'Empty', tier: 0, sTier: false })),
]

let normalized: string[] | null = null
const NORMALIZED = () => (normalized ??= ALL_ROOMS.map((r) => normalize(r.name)))

const FOLD: Record<string, string> = {
  ı: 'i', ì: 'i', í: 'i', î: 'i', ï: 'i',
  ş: 's', ğ: 'g', ç: 'c',
  ü: 'u', ù: 'u', ú: 'u', û: 'u',
  ö: 'o', ò: 'o', ó: 'o', ô: 'o',
  é: 'e', è: 'e', ê: 'e', ë: 'e',
  à: 'a', á: 'a', â: 'a', ä: 'a',
}

/** Lowercase ASCII letters and single spaces only. Apostrophes are dropped so
 *  "Jeweller's" and "Jewellers" compare equal. */
export function normalize(s: string): string {
  let out = ''
  let space = true
  for (const ch of s.toLowerCase()) {
    if (ch === "'" || ch === '’' || ch === '`' || ch === '̇') continue
    const c = ch >= 'a' && ch <= 'z' ? ch : FOLD[ch]
    if (c) {
      out += c
      space = false
    } else if (!space) {
      out += ' '
      space = true
    }
  }
  return out.trimEnd()
}

export function levenshtein(a: string, b: string): number {
  const A = [...a]
  const B = [...b]
  let prev = Array.from({ length: B.length + 1 }, (_, i) => i)
  let cur = new Array<number>(B.length + 1).fill(0)
  for (let i = 1; i <= A.length; i++) {
    cur[0] = i
    for (let j = 1; j <= B.length; j++) {
      const sub = prev[j - 1] + (A[i - 1] !== B[j - 1] ? 1 : 0)
      cur[j] = Math.min(sub, prev[j] + 1, cur[j - 1] + 1)
    }
    ;[prev, cur] = [cur, prev]
  }
  return prev[B.length]
}

/** Best room for an OCR'd name, if it is close enough, with the edit distance. */
export function matchRoom(text: string): { room: Room; dist: number } | null {
  let norm = normalize(text)
  // A tier numeral ("I", "II", "III") read in front of the name.
  for (;;) {
    const sp = norm.indexOf(' ')
    if (sp < 0) break
    const first = norm.slice(0, sp)
    if (first.length <= 3 && [...first].every((c) => c === 'i' || c === 'l')) norm = norm.slice(sp + 1)
    else break
  }
  if (!norm) return null
  let best = -1
  let bestD = Infinity
  const names = NORMALIZED()
  names.forEach((n, i) => {
    const d = levenshtein(norm, n)
    if (d < bestD) {
      bestD = d
      best = i
    }
  })
  if (best < 0) return null
  const limit = Math.max(1, Math.floor(names[best].length / 4))
  return bestD <= limit ? { room: ALL_ROOMS[best], dist: bestD } : null
}

/** Matches the start of a token list (the text after "upgrade to") against
 *  room names, trying every prefix length, so trailing OCR junk is ignored. */
export function matchRoomPrefix(tokens: string[]): Room | null {
  let best: { room: Room; dist: number } | null = null
  for (let n = 1; n <= Math.min(tokens.length, 5); n++) {
    const m = matchRoom(tokens.slice(0, n).join(' '))
    if (m && (!best || m.dist < best.dist)) best = m
  }
  return best?.room ?? null
}

export function roomByName(name: string): Room | null {
  return ALL_ROOMS.find((r) => r.name === name) ?? null
}

/**
 * Best room named anywhere in `text`: tries every run of up to 6 words, so OCR
 * junk before or after the name ("TEEN HALLS |") is ignored. The longest
 * name that matches wins, less two letters per edit, so "JEWELTERS WORKSHOP"
 * is Jeweller's Workshop, not Workshop. With nothing close enough, a
 * looser limit (a third of the name) is accepted when the runner-up room is
 * clearly worse.
 */
export function findRoom(text: string): Room | null {
  const toks = normalize(text).split(' ').filter(Boolean)
  const names = NORMALIZED()
  let best: { i: number; score: number } | null = null
  let loose: { i: number; d: number; second: number } | null = null
  for (let a = 0; a < toks.length; a++) {
    for (let b = a + 1; b <= Math.min(toks.length, a + 6); b++) {
      const span = toks.slice(a, b).join(' ')
      let bi = -1
      let bd = Infinity
      let second = Infinity
      names.forEach((n, i) => {
        const d = levenshtein(span, n)
        if (d < bd) {
          second = bd
          bd = d
          bi = i
        } else if (d < second) second = d
      })
      const len = names[bi].length
      if (bd <= Math.max(1, Math.floor(len / 4))) {
        const score = len - 2 * bd
        if (!best || score > best.score) best = { i: bi, score }
      } else if (bd <= Math.floor(len / 3) && second >= bd + 3 && (!loose || bd < loose.d)) {
        loose = { i: bi, d: bd, second }
      }
    }
  }
  const pick = best?.i ?? loose?.i
  return pick === undefined ? null : ALL_ROOMS[pick]
}
