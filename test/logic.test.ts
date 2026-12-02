import { describe, expect, it } from 'vitest'
import { type Choice, decide, type Kind, type Outlook, parseChoice, parseRemaining, reachT3, targetName, titleParts, type Verdict, BLUE, GREEN, RED, YELLOW } from '../src/decide'
import { APEX, ENTRANCE, type Edge } from '../src/layout'
import { backup, plan } from '../src/plan'
import { DEFAULT_CONFIG, matchRoom, matchRoomPrefix, type Room } from '../src/rooms'
import { cleanOrder } from '../src/settings'

const room = (name: string): Room | null => matchRoom(name)?.room ?? null
const choice = (kind: Kind, target: string): Choice => ({ architect: target, kind, target: room(target), rawTarget: target, right: null })
const MID: Outlook = { left: 5, eligible: 10 }
const P = DEFAULT_CONFIG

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
    const d = (cur: string, cs: Choice[]) => killed(decide(room(cur), cs, [], MID, P))
    expect(d('Cellar', [choice('change', 'Hatchery'), choice('change', 'Vault')])).toBe('Vault')
    expect(d('Vault', [choice('upgrade', 'Treasury'), choice('change', 'Hall of Locks')])).toBe('Treasury')
    expect(d('Guardhouse', [choice('upgrade', 'Barracks'), choice('change', 'Corruption Chamber')])).toBe('Corruption Chamber')
    expect(d('Locus of Corruption', [choice('change', 'Vault'), choice('change', 'Hatchery')])).toBe('none')
    expect(d('Guardhouse', [choice('upgrade', 'Barracks'), choice('change', 'Hatchery')])).toBe('Hatchery')
    expect(decide(room('Guardhouse'), [choice('change', 'Hatchery'), choice('upgrade', 'Barracks')], [], MID, P).type).toBe('reroll')
    expect(d('Guardhouse', [choice('change', 'Cellar'), choice('change', 'Hatchery')])).toBe('any')
  })

  it('two S tier choices', () => {
    const others = (names: string[]) => names.map(room).filter((r): r is Room => !!r)
    const d = (cur: string, cs: Choice[], o: string[] = []) => killed(decide(room(cur), cs, others(o), MID, P))
    const pair = [choice('change', 'Sacrificial Chamber'), choice('change', 'Vault')]
    expect(d('Cloister', pair, ['Locus of Corruption', 'Hatchery'])).toBe('Sacrificial Chamber')
    expect(d('Cloister', pair, ['Hall of Offerings'])).toBe('Vault')
    expect(d('Cloister', pair, ['Treasury', 'Hall of Offerings'])).toBe('Sacrificial Chamber')
    expect(d('Cellar', [choice('change', "Gemcutter's Workshop"), choice('change', 'Cradle of Creation')])).toBe('Cradle of Creation')
    expect(d('Cellar', [choice('change', 'Corruption Chamber'), choice('change', "Gemcutter's Workshop")])).toBe("Gemcutter's Workshop")
    expect(d("Gemcutter's Workshop", [choice('upgrade', 'Department of Thaumaturgy'), choice('change', 'Corruption Chamber')])).toBe(
      'Department of Thaumaturgy',
    )
    expect(d('Vault', [choice('upgrade', 'Treasury'), choice('change', 'Corruption Chamber')])).toBe('Corruption Chamber')
  })

  it('prices and time left', () => {
    const pair = [choice('upgrade', 'Apex of Ascension'), choice('change', 'Corruption Chamber')]
    const early = { left: 10, eligible: 10 }
    const d = (cur: string, cs: Choice[], o: Outlook) => killed(decide(room(cur), cs, [], o, P))
    expect(d('Hall of Offerings', pair, early)).toBe('Corruption Chamber')
    expect(d('Hall of Offerings', pair, { left: 6, eligible: 10 })).toBe('Apex of Ascension')
    const changeOnly = [choice('change', 'Corruption Chamber'), choice('change', 'Hatchery')]
    expect(d('Hall of Offerings', changeOnly, early)).toBe('Corruption Chamber')
    expect(d('Hall of Offerings', changeOnly, { left: 1, eligible: 10 })).toBe('none')
    expect(d('Department of Thaumaturgy', [choice('change', 'Cradle of Creation')], early)).toBe('Cradle of Creation')
  })

  it('user order breaks ties', () => {
    // One incursion left: neither result can reach tier 3, so both are worth 0c.
    const pair = [choice('change', 'Sacrificial Chamber'), choice('change', 'Vault')]
    const late = { left: 1, eligible: 10 }
    expect(killed(decide(room('Cloister'), pair, [], late, P))).toBe('Sacrificial Chamber')
    const currencyFirst = { ...P, order: cleanOrder(['Currency']) }
    expect(currencyFirst.order).toEqual(['Currency', 'Atziri', 'Gems', 'Corrupting', 'Sacrificing'])
    expect(killed(decide(room('Cloister'), pair, [], late, currencyFirst))).toBe('Vault')
    expect(cleanOrder(['Gems', 'Gems', 'Nope', 3])).toEqual(['Gems', 'Atziri', 'Corrupting', 'Sacrificing', 'Currency'])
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
    const c = parseChoice('TICABA, ARCHITECT OF THE ARENA (KILL TO CHANGE TO HATCHERY)')
    expect(c).toMatchObject({ architect: 'TICABA', kind: 'change', target: { name: 'Hatchery' } })
    const u = parseChoice('CITAQUAtOTt„ ARCHITECT OF THE SWARM (KILL TO UPGRADE TO ROYAL FORCE)')
    expect(u).toMatchObject({ kind: 'upgrade', target: { name: 'Royal Forge' } })
  })
})
