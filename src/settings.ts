import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { type Config, DEFAULT_PRICES, S_FAMILIES, type SFamily } from './rooms'

export const STORAGE_PRICES = 'prices'
export const STORAGE_ORDER = 'order'
export const STORAGE_LAST_LOG = 'lastLog'

export interface LastLog {
  at: number
  log: string[]
}

/** The user's prices and family order; anything missing or invalid falls back to the defaults. */
export async function loadConfig(ctx: ScalpelPluginContext): Promise<Config> {
  const [storedPrices, storedOrder] = await Promise.all([
    ctx.storage.get<Record<string, unknown>>(STORAGE_PRICES).catch(() => null),
    ctx.storage.get<unknown>(STORAGE_ORDER).catch(() => null),
  ])
  const prices = { ...DEFAULT_PRICES }
  for (const f of S_FAMILIES) {
    const v = storedPrices?.[f]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) prices[f] = v
  }
  return { prices, order: cleanOrder(storedOrder) }
}

/** Every S tier family exactly once: stored ones first, in their order, then any missing. */
export function cleanOrder(raw: unknown): SFamily[] {
  const known = new Set<string>(S_FAMILIES)
  const seen = new Set<string>()
  const out: SFamily[] = []
  for (const f of Array.isArray(raw) ? raw : []) {
    if (typeof f === 'string' && known.has(f) && !seen.has(f)) {
      seen.add(f)
      out.push(f as SFamily)
    }
  }
  for (const f of S_FAMILIES) if (!seen.has(f)) out.push(f)
  return out
}
