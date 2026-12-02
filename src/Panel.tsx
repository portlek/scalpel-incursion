import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import { DEFAULT_PRICES, type Prices, S_FAMILIES, type SFamily } from './rooms'
import { type LastLog, loadPrices, STORAGE_LAST_LOG, STORAGE_PRICES } from './settings'

const T3_ROOM: Record<SFamily, string> = {
  Atziri: 'Cradle of Creation',
  Gems: "Doryani's Institute",
  Corrupting: 'Locus of Corruption',
  Sacrificing: 'Apex of Ascension',
  Currency: 'Wealth of the Vaal',
}

const box: React.CSSProperties = {
  background: 'var(--bg-card, #15181e)',
  border: '1px solid var(--border, #2a2f38)',
  borderRadius: 6,
  padding: 12,
}

export function Panel({ ctx }: { ctx: ScalpelPluginContext }) {
  const [prices, setPrices] = useState<Prices | null>(null)
  const [last, setLast] = useState<LastLog | null>(null)

  const reloadLog = () => void ctx.storage.get<LastLog>(STORAGE_LAST_LOG).then(setLast).catch(() => undefined)
  useEffect(() => {
    void loadPrices(ctx).then(setPrices)
    reloadLog()
  }, [])

  const save = (next: Prices) => {
    setPrices(next)
    void ctx.storage.set(STORAGE_PRICES, next)
  }

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto', height: '100%' }}>
      <div style={box}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>How to use</div>
        <div style={{ color: 'var(--text-dim, #9aa0a8)', lineHeight: 1.5 }}>
          Bind <b>Toggle Incursion Helper</b> in Settings → Macros. Press it on Alva's Temple of Atzoatl screen: the box at the right
          shows which architect to kill (RIGHT/LEFT, CHANGE/UPGRADE) and which way the door to open leaves this room. Press it again
          or Esc to hide it.
        </div>
      </div>

      <div style={box}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Tier 3 temple prices (chaos)</div>
        <div style={{ color: 'var(--text-dim, #9aa0a8)', marginBottom: 8 }}>
          Results are valued as price × chance to reach tier 3; ties follow this order, top first.
        </div>
        {prices && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 6, alignItems: 'center', maxWidth: 360 }}>
            {S_FAMILIES.map((f) => (
              <label key={f} style={{ display: 'contents' }}>
                <span>{T3_ROOM[f]}</span>
                <input
                  type="number"
                  min={0}
                  value={prices[f]}
                  onChange={(e) => save({ ...prices, [f]: Math.max(0, Number(e.target.value) || 0) })}
                  style={{ background: 'var(--bg, #0c0e12)', color: 'inherit', border: '1px solid var(--border, #2a2f38)', borderRadius: 4, padding: '3px 6px' }}
                />
              </label>
            ))}
            <button
              type="button"
              onClick={() => save({ ...DEFAULT_PRICES })}
              style={{ gridColumn: '1 / -1', justifySelf: 'start', marginTop: 4, background: 'transparent', color: 'var(--accent, #c8a060)', border: 'none', cursor: 'pointer', padding: 0 }}
            >
              Reset to defaults
            </button>
          </div>
        )}
      </div>

      <div style={box}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span style={{ fontWeight: 600 }}>Last reading</span>
          <button type="button" onClick={reloadLog} style={{ background: 'transparent', color: 'var(--accent, #c8a060)', border: 'none', cursor: 'pointer' }}>
            Refresh
          </button>
        </div>
        {last ? (
          <>
            <div style={{ color: 'var(--text-dim, #9aa0a8)', marginBottom: 6 }}>{new Date(last.at).toLocaleString()}</div>
            <pre style={{ margin: 0, fontSize: 11, whiteSpace: 'pre-wrap', userSelect: 'text' }}>{last.log.join('\n')}</pre>
          </>
        ) : (
          <div style={{ color: 'var(--text-dim, #9aa0a8)' }}>No reading yet.</div>
        )}
      </div>
    </div>
  )
}
