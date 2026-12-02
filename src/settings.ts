import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { DEFAULT_PRICES, type Prices, S_FAMILIES } from './rooms'

export const STORAGE_PRICES = 'prices'
export const STORAGE_LAST_LOG = 'lastLog'

export interface LastLog {
  at: number
  log: string[]
}

export async function loadPrices(ctx: ScalpelPluginContext): Promise<Prices> {
  const stored = (await ctx.storage.get<Partial<Prices>>(STORAGE_PRICES).catch(() => null)) ?? {}
  const out = { ...DEFAULT_PRICES }
  for (const f of S_FAMILIES) {
    const v = stored[f]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[f] = v
  }
  return out
}
