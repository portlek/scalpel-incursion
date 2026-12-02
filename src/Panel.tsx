import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import { type Config, DEFAULT_CONFIG, type SFamily } from './rooms'
import { type LastLog, loadConfig, STORAGE_LAST_LOG, STORAGE_ORDER, STORAGE_PRICES } from './settings'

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

const linkButton: React.CSSProperties = { background: 'transparent', color: 'var(--accent, #c8a060)', border: 'none', cursor: 'pointer', padding: 0 }
const iconButton: React.CSSProperties = { ...linkButton, color: 'var(--text-dim, #9aa0a8)', width: 18, fontSize: 11 }

function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function Panel({ ctx }: { ctx: ScalpelPluginContext }) {
  const [cfg, setCfg] = useState<Config | null>(null)
  const [last, setLast] = useState<LastLog | null>(null)
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)

  const reloadLog = () => void ctx.storage.get<LastLog>(STORAGE_LAST_LOG).then(setLast).catch(() => undefined)
  useEffect(() => {
    void loadConfig(ctx).then(setCfg)
    reloadLog()
  }, [])

  const save = (next: Config) => {
    setCfg(next)
    void ctx.storage.set(STORAGE_PRICES, next.prices)
    void ctx.storage.set(STORAGE_ORDER, next.order)
  }
  const reorder = (from: number, to: number) => {
    if (cfg && from !== to && to >= 0 && to < cfg.order.length) save({ ...cfg, order: move(cfg.order, from, to) })
  }

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto', height: '100%' }}>
      <div style={box}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>How to use</div>
        <div style={{ color: 'var(--text-dim, #9aa0a8)', lineHeight: 1.5 }}>
          Bind <b>Toggle Incursion Helper</b> in Settings → Macros. Press it on Alva's Temple of Atzoatl screen: the box at the right
          shows which architect to kill (RIGHT/LEFT, CHANGE/UPGRADE) and, under DOOR, which way the door to open leaves this room.
          Press it again or Esc to hide it.
        </div>
      </div>

      <div style={box}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Room priority</div>
        <div style={{ color: 'var(--text-dim, #9aa0a8)', marginBottom: 8, lineHeight: 1.5 }}>
          Drag to reorder, most wanted first. Each result is valued as its tier 3 price × the chance to reach tier 3 with the incursions
          left; when two results are worth the same, the higher one here wins.
        </div>
        {cfg && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 420 }}>
            {cfg.order.map((f, i) => (
              <div
                key={f}
                draggable
                onDragStart={(e) => {
                  setDragging(i)
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', String(i))
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  if (over !== i) setOver(i)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  if (dragging !== null) reorder(dragging, i)
                  setDragging(null)
                  setOver(null)
                }}
                onDragEnd={() => {
                  setDragging(null)
                  setOver(null)
                }}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '14px 18px 1fr 80px 18px 18px',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 6px',
                  borderRadius: 4,
                  background: 'var(--bg, #0c0e12)',
                  border: `1px solid ${over === i && dragging !== null && dragging !== i ? 'var(--accent, #c8a060)' : 'var(--border, #2a2f38)'}`,
                  opacity: dragging === i ? 0.5 : 1,
                  cursor: 'grab',
                }}
              >
                <span style={{ color: 'var(--text-dim, #9aa0a8)', letterSpacing: -2 }}>⋮⋮</span>
                <span style={{ color: 'var(--text-dim, #9aa0a8)' }}>{i + 1}.</span>
                <span>{T3_ROOM[f]}</span>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input
                    type="number"
                    min={0}
                    value={cfg.prices[f]}
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    onChange={(e) => save({ ...cfg, prices: { ...cfg.prices, [f]: Math.max(0, Number(e.target.value) || 0) } })}
                    style={{ width: 56, background: 'var(--bg-card, #15181e)', color: 'inherit', border: '1px solid var(--border, #2a2f38)', borderRadius: 4, padding: '2px 4px', cursor: 'text' }}
                  />
                  <span style={{ color: 'var(--text-dim, #9aa0a8)' }}>c</span>
                </label>
                <button type="button" title="Move up" disabled={i === 0} onClick={() => reorder(i, i - 1)} style={{ ...iconButton, opacity: i === 0 ? 0.3 : 1 }}>
                  ▲
                </button>
                <button
                  type="button"
                  title="Move down"
                  disabled={i === cfg.order.length - 1}
                  onClick={() => reorder(i, i + 1)}
                  style={{ ...iconButton, opacity: i === cfg.order.length - 1 ? 0.3 : 1 }}
                >
                  ▼
                </button>
              </div>
            ))}
            <button type="button" onClick={() => save({ prices: { ...DEFAULT_CONFIG.prices }, order: [...DEFAULT_CONFIG.order] })} style={{ ...linkButton, alignSelf: 'start', marginTop: 4 }}>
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
