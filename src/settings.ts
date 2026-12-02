import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { type Config, DEFAULT_CONFIG, DEFAULT_ORDER, type RoomFamily } from './rooms'

export const STORAGE_ORDER = 'order'
export const STORAGE_WANTED = 'wanted'
export const STORAGE_DOUBLE_UPGRADE = 'doubleUpgrade'
export const STORAGE_LAST_LOG = 'lastLog'

export interface LastLog {
  at: number
  log: string[]
}

/** The player's family order and wanted count; missing or invalid values fall back to the defaults. */
export async function loadConfig(ctx: ScalpelPluginContext): Promise<Config> {
  const [order, wanted, double] = await Promise.all([
    ctx.storage.get<unknown>(STORAGE_ORDER).catch(() => null),
    ctx.storage.get<unknown>(STORAGE_WANTED).catch(() => null),
    ctx.storage.get<unknown>(STORAGE_DOUBLE_UPGRADE).catch(() => null),
  ])
  return cleanConfig(order, wanted, double)
}

export function cleanConfig(order: unknown, wanted: unknown, doubleUpgrade?: unknown): Config {
  const o = cleanOrder(order)
  const w = typeof wanted === 'number' && Number.isInteger(wanted) ? Math.max(0, Math.min(o.length, wanted)) : DEFAULT_CONFIG.wanted
  const d = typeof doubleUpgrade === 'boolean' ? doubleUpgrade : DEFAULT_CONFIG.doubleUpgrade
  return { order: o, wanted: w, doubleUpgrade: d }
}

/** Every room family exactly once: stored ones first, in their order, then any
 *  missing ones in the default order. */
export function cleanOrder(raw: unknown): RoomFamily[] {
  const known = new Set<string>(DEFAULT_ORDER)
  const seen = new Set<string>()
  const out: RoomFamily[] = []
  for (const f of Array.isArray(raw) ? raw : []) {
    if (typeof f === 'string' && known.has(f) && !seen.has(f)) {
      seen.add(f)
      out.push(f as RoomFamily)
    }
  }
  for (const f of DEFAULT_ORDER) if (!seen.has(f)) out.push(f)
  return out
}
