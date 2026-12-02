import { describe, expect, it } from 'vitest'
import { type Choice, decide, type Kind, type Outlook, parseChoice, parseRemaining, reachT3, targetName, titleParts, type Verdict, BLUE, GREEN, RED, YELLOW } from '../src/decide'
import { APEX, ENTRANCE, type Edge } from '../src/layout'
import { backup, plan } from '../src/plan'
import { changeResult, DEFAULT_CONFIG, matchRoom, matchRoomPrefix, type Room, upgradeResult } from '../src/rooms'
import { cleanConfig, cleanOrder } from '../src/settings'

const room = (name: string): Room | null => matchRoom(name)?.room ?? null
const choice = (kind: Kind, target: string): Choice => ({ architect: target, kind, target: room(target), rawTarget: target, right: null })
const MID: Outlook = { left: 5, eligible: 10 }
const P = DEFAULT_CONFIG
/** Without the extra-tier upgrade passive. */
const SINGLE = { ...DEFAULT_CONFIG, powerStruggle: 'off' as const }

function killed(v: Verdict): string | null {
  switch (v.type) {
    case 'kill':
    case 'reroll':
      return targetName(v.choice)
    case 'killNone':
      return 'none'
    case 'doesntMatter':
      return 'any'
    case 'unread':
      return null
  }
}

describe('rooms', () => {
  it('matches noisy names', () => {
    expect(matchRoom("JEWELLER'S WORKSHOP")?.room.name).toBe("Jeweller's Workshop")
    expect(matchRoom('I Flame Workshop')?.room.name).toBe('Flame Workshop')
    expect(matchRoom('LOCUS OF CORRUPTlON')?.room.name).toBe('Locus of Corruption')
    expect(matchRoom('Storm of Corruption')?.room.name).toBe('Storm of Corruption')
    expect(matchRoom('Hello world')).toBeNull()
    expect(matchRoom('CRADLE OF CREATION')?.room.family).toBe('Atziri')
    expect(matchRoom('Anomaly Research Lab')?.room.tier).toBe(1)
    expect(matchRoom('PASSAGEWAYS')?.room.tier).toBe(0)
    expect(matchRoomPrefix('treasury room x'.split(' '))?.name).toBe('Treasury')
  })
})

describe('plan', () => {
  it('already connected needs nothing', () => {
    const conn: Edge[] = [[7, 11], [4, 7], [1, 4], [0, 1]]
    expect(plan(conn, ENTRANCE, [APEX], null)).toEqual([])
  })

  it('prefers a door on the current room', () => {
    const p = plan([[7, 11]], ENTRANCE, [APEX], 4)
    expect(p).toHaveLength(3)
    expect(p.some(([a, b]) => a === 4 || b === 4)).toBe(true)
  })

  it('offers a backup door from the current room', () => {
    // Flame Workshop(6)-Tunnels(7)-Pools(3) cut off; shortest link is Tunnels-Entrance.
    const conn: Edge[] = [[0, 2], [1, 4], [2, 5], [3, 7], [5, 9], [6, 7], [8, 9], [8, 11], [8, 12], [9, 12], [11, 12]]
    expect(plan(conn, ENTRANCE, [6], 6)).toEqual([[7, 11]])
    expect(backup(conn, ENTRANCE, 6)).toEqual({ door: [6, 10], rest: [[10, 11]] })
  })

  it('no backup when linked or door already on current', () => {
    const conn: Edge[] = [[8, 11], [5, 8], [2, 5], [0, 2]]
    expect(backup(conn, ENTRANCE, 8)).toBeNull()
    expect(backup(conn, ENTRANCE, 6)).toBeNull()
  })

  it('isolated current room gets a door', () => {
    const conn: Edge[] = [[8, 11], [5, 8], [2, 5], [0, 2]]
    const p = plan(conn, ENTRANCE, [APEX, 6], 6)
    expect(p).toHaveLength(2)
    expect(p.some(([a, b]) => a === 6 || b === 6)).toBe(true)
  })
})

describe('decide', () => {
  it('title colours', () => {
    expect(titleParts({ ...choice('upgrade', 'Treasury'), right: false })).toEqual([['LEFT ', RED], ['UPGRADE', YELLOW]])
    expect(titleParts({ ...choice('change', 'Vault'), right: true })).toEqual([['RIGHT ', BLUE], ['CHANGE', GREEN]])
    expect(titleParts({ ...choice('upgrade', 'Treasury'), right: true })).toEqual([['RIGHT ', BLUE], ['UPGRADE', YELLOW]])
  })

  it('decisions', () => {
    const d = (cur: string, cs: Choice[]) => killed(decide(room(cur), cs, MID, P))
    expect(d('Cellar', [choice('change', 'Hatchery'), choice('change', 'Vault')])).toBe('Vault')
    expect(d('Vault', [choice('upgrade', 'Treasury'), choice('change', 'Hall of Locks')])).toBe('Treasury')
    expect(d('Guardhouse', [choice('upgrade', 'Barracks'), choice('change', 'Corruption Chamber')])).toBe('Corruption Chamber')
    expect(d('Locus of Corruption', [choice('change', 'Vault'), choice('change', 'Hatchery')])).toBe('none')
    expect(d('Guardhouse', [choice('upgrade', 'Barracks'), choice('change', 'Hatchery')])).toBe('Hatchery')
    expect(decide(room('Guardhouse'), [choice('change', 'Hatchery'), choice('upgrade', 'Barracks')], MID, P).type).toBe('reroll')
    expect(d('Guardhouse', [choice('change', 'Cellar'), choice('change', 'Hatchery')])).toBe('any')
  })

  it('follows the default order', () => {
    const d = (cur: string, cs: Choice[]) => killed(decide(room(cur), cs, MID, P))
    expect(d('Cloister', [choice('change', 'Sacrificial Chamber'), choice('change', 'Vault')])).toBe('Sacrificial Chamber')
    expect(d('Cellar', [choice('change', "Gemcutter's Workshop"), choice('change', 'Cradle of Creation')])).toBe('Cradle of Creation')
    expect(d('Cellar', [choice('change', 'Corruption Chamber'), choice('change', "Gemcutter's Workshop")])).toBe("Gemcutter's Workshop")
    // Same family: the upgrade wins.
    expect(d("Gemcutter's Workshop", [choice('upgrade', 'Department of Thaumaturgy'), choice('change', 'Corruption Chamber')])).toBe(
      'Department of Thaumaturgy',
    )
    // Upgrading Vault is a sure Wealth of the Vaal: not traded for a maybe Corruption.
    expect(d('Vault', [choice('upgrade', 'Treasury'), choice('change', 'Corruption Chamber')])).toBe('Treasury')
    expect(d('Department of Thaumaturgy', [choice('change', 'Cradle of Creation')])).toBe('Cradle of Creation')
  })

  it('skips rooms that can no longer reach tier 3', () => {
    const pair = [choice('upgrade', 'Apex of Ascension'), choice('change', 'Corruption Chamber')]
    const d = (cs: Choice[], o: Outlook) => killed(decide(room('Hall of Offerings'), cs, o, SINGLE))
    // Apex of Ascension is a sure tier 3: kept over a fresh Corruption Chamber.
    expect(d(pair, { left: 10, eligible: 10 })).toBe('Apex of Ascension')
    // One incursion left: a fresh tier 1 room cannot reach tier 3, finishing this one can.
    expect(d(pair, { left: 1, eligible: 10 })).toBe('Apex of Ascension')
    const changeOnly = [choice('change', 'Corruption Chamber'), choice('change', 'Hatchery')]
    expect(d(changeOnly, { left: 1, eligible: 10 })).toBe('none')
  })

  it("follows the player's order", () => {
    const currencyFirst = cleanConfig(['Currency'], 5)
    expect(currencyFirst.order.slice(0, 5)).toEqual(['Currency', 'Atziri', 'Gems', 'Corrupting', 'Sacrificing'])
    expect(currencyFirst.order).toHaveLength(25)
    const d = (cur: string, cs: Choice[]) => killed(decide(room(cur), cs, MID, currencyFirst))
    expect(d('Cloister', [choice('change', 'Sacrificial Chamber'), choice('change', 'Vault')])).toBe('Vault')
    expect(d('Vault', [choice('upgrade', 'Treasury'), choice('change', 'Corruption Chamber')])).toBe('Treasury')
    expect(d('Cellar', [choice('change', 'Vault'), choice('change', 'Cradle of Creation')])).toBe('Vault')
    expect(cleanOrder(['Gems', 'Gems', 'Nope', 3]).slice(0, 6)).toEqual(['Gems', 'Atziri', 'Corrupting', 'Sacrificing', 'Currency', 'Strongboxes'])
  })

  it('counts the extra-tier upgrade passive', () => {
    expect(DEFAULT_CONFIG.powerStruggle).toBe('upgrade')
    // The panel names the tier 2 room; the room really goes to tier 3.
    expect(upgradeResult(room('Hall of Offerings')!, P).name).toBe('Apex of Ascension')
    expect(upgradeResult(room('Hall of Offerings')!, SINGLE).name).toBe('Hall of Offerings')
    expect(upgradeResult(room('Apex of Ascension')!, P).name).toBe('Apex of Ascension')
    // A fresh tier 1 room needs one upgrade, not two.
    expect(reachT3(1, { left: 1, eligible: 10 }, 2)).toBeCloseTo(0.1)
    expect(reachT3(1, { left: 1, eligible: 10 }, 1)).toBe(0)
    // One incursion left after this: a fresh Corruption Chamber could still make
    // tier 3 (10%), but the upgrade is a sure Apex of Ascension.
    const pair = [choice('upgrade', 'Apex of Ascension'), choice('change', 'Corruption Chamber')]
    expect(killed(decide(room('Hall of Offerings'), pair, { left: 1, eligible: 10 }, P))).toBe('Apex of Ascension')
    // Last incursion in Sacrificial Chamber: the upgrade is really Apex of Ascension.
    const last = [choice('upgrade', 'Hall of Offerings'), choice('change', "Gemcutter's Workshop")]
    expect(killed(decide(room('Sacrificial Chamber'), last, { left: 0, eligible: 10 }, P))).toBe('Hall of Offerings')
    // Upgrading Vault lands on Wealth of the Vaal (tier 3, certain) ...
    const vault = [choice('upgrade', 'Treasury'), choice('change', 'Corruption Chamber')]
    expect(killed(decide(room('Vault'), vault, { left: 0, eligible: 10 }, P))).toBe('Treasury')
    // ... and stays the pick with time left: a sure tier 3 beats a maybe.
    expect(killed(decide(room('Vault'), vault, { left: 6, eligible: 10 }, P))).toBe('Treasury')
    expect(cleanConfig(null, null, false).powerStruggle).toBe('off')
    expect(cleanConfig(null, null, true).powerStruggle).toBe('upgrade')
    expect(cleanConfig(null, null, 'change').powerStruggle).toBe('change')
    expect(cleanConfig(null, null, 'x').powerStruggle).toBe('upgrade')
  })

  it('counts Power Struggle option 2 (resident kills add their tier)', () => {
    const opt2 = { ...DEFAULT_CONFIG, powerStruggle: 'change' as const }
    const cur = room('Hall of Offerings')
    expect(changeResult(room('Corruption Chamber')!, cur, opt2).name).toBe('Locus of Corruption')
    expect(changeResult(room('Corruption Chamber')!, room('Sacrificial Chamber'), opt2).name).toBe('Catalyst of Corruption')
    // An untiered room has no resident: the change gives a tier 1 room.
    expect(changeResult(room('Corruption Chamber')!, room('Cellar'), opt2).name).toBe('Corruption Chamber')
    // Upgrades add one tier with option 2.
    expect(upgradeResult(room('Hall of Offerings')!, opt2).name).toBe('Hall of Offerings')
    // In Hall of Offerings: changing to Corruption gives a sure Locus of Corruption,
    // higher in the order than the sure Apex of Ascension from the upgrade.
    const cs = [choice('upgrade', 'Apex of Ascension'), choice('change', 'Corruption Chamber')]
    expect(killed(decide(cur, cs, { left: 3, eligible: 10 }, opt2))).toBe('Corruption Chamber')
  })

  it('weighs tier 3 chances', () => {
    const top = cleanConfig(['Gems'], 5)
    // The first family in the order comes first while it can reach tier 3, even over a sure tier 3.
    const gemsOrApex = [choice('upgrade', 'Hall of Offerings'), choice('change', "Gemcutter's Workshop")]
    expect(killed(decide(room('Sacrificial Chamber'), gemsOrApex, { left: 3, eligible: 10 }, top))).toBe("Gemcutter's Workshop")
    // ... but not when it no longer can.
    expect(killed(decide(room('Sacrificial Chamber'), gemsOrApex, { left: 0, eligible: 10 }, top))).toBe('Hall of Offerings')
    // Two maybes (no passive): chance x worth. Corruption (3rd) needs two upgrades,
    // Treasury (Currency, 5th) one. Few incursions left: the likelier one wins.
    const maybe = [choice('upgrade', 'Treasury'), choice('change', 'Corruption Chamber')]
    expect(killed(decide(room('Vault'), maybe, { left: 2, eligible: 10 }, SINGLE))).toBe('Treasury')
    // Many left, few rooms in play: Corruption's chance catches up and its worth decides.
    expect(killed(decide(room('Vault'), maybe, { left: 11, eligible: 4 }, SINGLE))).toBe('Corruption Chamber')
  })

  it('prefers the higher final tier when tier 3 is out of reach', () => {
    // In game: last incursion in Sacrificial Chamber.
    const cs = [choice('upgrade', 'Hall of Offerings'), choice('change', "Gemcutter's Workshop")]
    const last = { left: 0, eligible: 10 }
    expect(killed(decide(room('Sacrificial Chamber'), cs, last, P))).toBe('Hall of Offerings')
    // Without the passive and with time left, both are a maybe: Hall of Offerings
    // needs one more upgrade (47%), Gemcutter's two (11%); Gems is worth 4x (two
    // places higher), still short of the likelier upgrade.
    expect(killed(decide(room('Sacrificial Chamber'), cs, { left: 6, eligible: 10 }, SINGLE))).toBe('Hall of Offerings')
    // Same tier at the end: the order decides.
    expect(killed(decide(room('Cellar'), [choice('change', 'Vault'), choice('change', 'Corruption Chamber')], last, P))).toBe('Corruption Chamber')
    // A tier 2 room is not swapped for a fresh tier 1 at the end.
    expect(killed(decide(room('Hall of Offerings'), [choice('change', "Gemcutter's Workshop")], last, P))).toBe('none')
  })

  it('kills for Cradle of Creation over a non S upgrade', () => {
    const cs = [choice('upgrade', 'Hall of Heroes'), choice('change', 'Cradle of Creation')]
    expect(killed(decide(room('Hall of Mettle'), cs, { left: 11, eligible: 11 }, P))).toBe('Cradle of Creation')
  })

  it('treats only rooms above the line as wanted', () => {
    // Defaults: Breach is below the line, so the choice does not matter.
    const pick = [choice('change', 'Anomaly Research Lab'), choice('change', 'Hatchery')]
    expect(killed(decide(room('Cellar'), pick, MID, P))).toBe('any')
    // Breach moved to the top and the line moved down by one: now it is wanted.
    const breachFirst = cleanConfig(['Breach'], 6)
    expect(killed(decide(room('Cellar'), pick, MID, breachFirst))).toBe('Anomaly Research Lab')
    expect(killed(decide(room('Cellar'), [choice('change', 'Vault'), ...pick], MID, breachFirst))).toBe('Anomaly Research Lab')
    // Line at the top: nothing is wanted, not even Cradle of Creation.
    const nothing = cleanConfig(null, 0)
    expect(killed(decide(room('Cellar'), [choice('change', 'Cradle of Creation'), choice('change', 'Hatchery')], MID, nothing))).toBe('any')
    expect(cleanConfig(null, 99).wanted).toBe(25)
    expect(cleanConfig(null, 'x').wanted).toBe(5)
  })

  it('reach chances and remaining count', () => {
    const o = { left: 10, eligible: 10 }
    expect(reachT3(3, o)).toBe(1)
    expect(reachT3(2, o)).toBeCloseTo(0.6513, 3)
    expect(reachT3(1, o)).toBeCloseTo(0.2639, 3)
    expect(reachT3(1, { left: 1, eligible: 10 })).toBe(0)
    expect(parseRemaining('2 INCURSIONS REMAINING')).toBe(2)
    expect(parseRemaining('l1 Incursions Remaining')).toBe(11)
  })

  it('parses architect lines', () => {
    // In-game reading: "TO" came out as "10" (dropped) and KILL / CHANGE misread.
    const cradle = parseChoice(') (Kier To CHANCE 10 CRADLE OF CREATION)')
    expect(cradle?.kind).toBe('change')
    expect(cradle?.target?.name).toBe('Cradle of Creation')
    expect(parseChoice('(Ke to UPGRADE TO HALL OF HEROES)')?.target?.name).toBe('Hall of Heroes')
    expect(parseChoice('(Kill to change)')).toBeNull()
    const c = parseChoice('TICABA, ARCHITECT OF THE ARENA (KILL TO CHANGE TO HATCHERY)')
    expect(c).toMatchObject({ architect: 'TICABA', kind: 'change', target: { name: 'Hatchery' } })
    const u = parseChoice('CITAQUAtOTt„ ARCHITECT OF THE SWARM (KILL TO UPGRADE TO ROYAL FORCE)')
    expect(u).toMatchObject({ kind: 'upgrade', target: { name: 'Royal Forge' } })
  })
})
