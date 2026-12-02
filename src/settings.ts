import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { type Config, S_FAMILIES, type SFamily } from './rooms'

export const STORAGE_ORDER = 'order'
export const STORAGE_LAST_LOG = 'lastLog'

export interface LastLog {
  at: number
  log: string[]
}

/** The player's family order; missing or invalid entries fall back to the default. */
export async function loadConfig(ctx: ScalpelPluginContext): Promise<Config> {
  const stored = await ctx.storage.get<unknown>(STORAGE_ORDER).catch(() => null)
  return { order: cleanOrder(stored) }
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
