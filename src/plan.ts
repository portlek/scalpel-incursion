/**
 * Which doors still have to be opened so that every required room is
 * reachable from the Entrance (a minimum Steiner tree on the 13 positions).
 */

import { type Edge, edges, SLOT_COUNT } from './layout'

const same = (e: Edge, f: Edge) => (e[0] === f[0] && e[1] === f[1]) || (e[0] === f[1] && e[1] === f[0])
const has = (list: Edge[], e: Edge) => list.some((f) => same(e, f))

/** Rooms reachable from `root` through existing connections. */
export function reachable(conn: Edge[], root: number): boolean[] {
  const seen = new Array<boolean>(SLOT_COUNT).fill(false)
  seen[root] = true
  const stack = [root]
  while (stack.length) {
    const n = stack.pop()!
    for (const [a, b] of conn) {
      const other = a === n ? b : b === n ? a : -1
      if (other >= 0 && !seen[other]) {
        seen[other] = true
        stack.push(other)
      }
    }
  }
  return seen
}

/** Smallest set of missing connections that joins `root` and all `terminals`.
 *  Ties prefer plans with more doors on `current` (openable in this incursion).
 *  Returns the missing edges of the chosen plan. */
export function plan(conn: Edge[], root: number, terminals: number[], current: number | null): Edge[] {
  return planAvoiding(conn, root, terminals, current, []) ?? []
}

/** A door on `current` that gives the current room a second route to `root`,
 *  for when the shortest route needs no door on it (all its doors are for
 *  later incursions). The backup route shares no missing door with the main
 *  route. Returns the door and the later doors it still needs. */
export function backup(conn: Edge[], root: number, current: number): { door: Edge; rest: Edge[] } | null {
  const main = plan(conn, root, [current], current)
  const comp = reachable(conn, current)
  if (comp[root] || main.some(([a, b]) => a === current || b === current)) return null
  let best: { door: Edge; rest: Edge[] } | null = null
  for (const door of edges()) {
    const [a, b] = door
    if (!((a === current && !comp[b]) || (b === current && !comp[a]))) continue
    const rest = planAvoiding([...conn, door], root, [current], null, main)
    if (rest && (!best || rest.length < best.rest.length)) best = { door, rest }
  }
  return best
}

function planAvoiding(
  conn: Edge[],
  root: number,
  terminals: number[],
  current: number | null,
  banned: Edge[],
): Edge[] | null {
  const required = new Array<boolean>(SLOT_COUNT).fill(false)
  required[root] = true
  for (const t of terminals) required[t] = true
  const optional = [...Array(SLOT_COUNT).keys()].filter((i) => !required[i])
  const touchesCurrent = (e: Edge) => current !== null && (e[0] === current || e[1] === current)

  // Existing connections first (free), then missing ones on the current room.
  const all = edges()
    .filter((e) => !has(banned, e))
    .map((e, i) => ({ e, i, k1: has(conn, e) ? 0 : 1, k2: touchesCurrent(e) ? 0 : 1 }))
    .sort((x, y) => x.k1 - y.k1 || x.k2 - y.k2 || x.i - y.i)
    .map((x) => x.e)

  let best: { key: [number, number, number]; missing: Edge[] } | null = null
  const parent = new Array<number>(SLOT_COUNT)
  const find = (x: number): number => {
    let r = x
    while (parent[r] !== r) r = parent[r]
    parent[x] = r
    return r
  }
  for (let mask = 0; mask < 1 << optional.length; mask++) {
    const inside = required.slice()
    let nodes = SLOT_COUNT - optional.length
    optional.forEach((n, bit) => {
      if (mask & (1 << bit)) {
        inside[n] = true
        nodes++
      }
    })
    // Kruskal on the induced subgraph.
    for (let i = 0; i < SLOT_COUNT; i++) parent[i] = i
    const missing: Edge[] = []
    let joined = 0
    for (const e of all) {
      const [a, b] = e
      if (!inside[a] || !inside[b]) continue
      const ra = find(a)
      const rb = find(b)
      if (ra !== rb) {
        parent[ra] = rb
        joined++
        if (!has(conn, e)) missing.push(e)
      }
    }
    if (joined + 1 !== nodes) continue // not connected
    const now = missing.filter(touchesCurrent).length
    const key: [number, number, number] = [missing.length, -now, nodes]
    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && (key[1] < best.key[1] || (key[1] === best.key[1] && key[2] < best.key[2])))) {
      best = { key, missing }
    }
  }
  return best?.missing ?? null
}
