import { HotkeyField, type ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import { ROOM_INFO } from './roomInfo'
import { type Config, DEFAULT_CONFIG, familyRooms, type PowerStruggle, type RoomFamily } from './rooms'
import { type LastLog, loadConfig, STORAGE_POWER_STRUGGLE, STORAGE_LAST_LOG, STORAGE_ORDER, STORAGE_WANTED } from './settings'

const box: React.CSSProperties = {
  background: 'var(--bg-card, #15181e)',
  border: '1px solid var(--border, #2a2f38)',
  borderRadius: 6,
  padding: 12,
}

const dim = 'var(--text-dim, #9aa0a8)'
const accent = 'var(--accent, #c8a060)'
const linkButton: React.CSSProperties = { background: 'transparent', color: accent, border: 'none', cursor: 'pointer', padding: 0 }
const iconButton: React.CSSProperties = { ...linkButton, color: dim, width: 18, fontSize: 11 }

/** The divider between wanted and unwanted rooms, as an item of the list. */
const CUT = '|' as const
type Item = RoomFamily | typeof CUT

function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

const toItems = (cfg: Config): Item[] => [...cfg.order.slice(0, cfg.wanted), CUT, ...cfg.order.slice(cfg.wanted)]
const fromItems = (items: Item[], cfg: Config): Config => ({
  ...cfg,
  order: items.filter((i): i is RoomFamily => i !== CUT),
  wanted: items.indexOf(CUT),
})

// --- Overlay hotkey -------------------------------------------------------
// Scalpel keeps the overlay toggle with its app macros, as the action
// "plugin-overlay:<id>". The SDK has no call to bind it, so the tab reads and
// writes that list through the host's settings bridge, like Settings → Macros.

interface Macro {
  action: string
  hotkey: string
  [k: string]: unknown
}
interface HostSettings {
  appMacros?: Macro[]
  hotkey?: string
  priceCheckHotkey?: string
  developerMode?: boolean
}
interface HostApi {
  getSettings(): Promise<HostSettings>
  setSetting(key: string, value: unknown): Promise<void>
  onSettingUpdated?(cb: (key: string, value: unknown) => void): () => void
}
function hostApi(): HostApi | null {
  const api = (window as unknown as { api?: Partial<HostApi> }).api
  return api?.getSettings && api.setSetting ? (api as HostApi) : null
}

function HotkeyBox({ ctx }: { ctx: ScalpelPluginContext }) {
  const action = `plugin-overlay:${ctx.pluginId}`
  const api = hostApi()
  const [hotkey, setHotkey] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    void api
      ?.getSettings()
      .then((s) => setHotkey(s.appMacros?.find((m) => m.action === action)?.hotkey ?? ''))
      .catch(() => setHotkey(''))
  }, [])

  const bind = async (next: string) => {
    if (!api) return
    const s = await api.getSettings()
    const macros = [...(s.appMacros ?? [])]
    if (next) {
      const clash = macros.some((m) => m.action !== action && m.hotkey === next) || s.hotkey === next || s.priceCheckHotkey === next
      if (clash) {
        setError(`${next} is already used by another Scalpel hotkey.`)
        return
      }
    }
    const i = macros.findIndex((m) => m.action === action)
    if (i >= 0) macros[i] = { ...macros[i], hotkey: next }
    else macros.push({ action, hotkey: next })
    await api.setSetting('appMacros', macros)
    setError('')
    setHotkey(next)
  }

  return (
    <div style={box}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Hotkey</div>
      <div style={{ color: dim, marginBottom: 8, lineHeight: 1.5 }}>
        Press it on Alva's Temple of Atzoatl screen to show the advice; press it again or Esc to hide it. It is the same key as{' '}
        <b>Toggle Incursion Helper</b> in Settings → Macros.
      </div>
      {!api ? (
        <div style={{ color: dim }}>Bind it in Settings → Macros.</div>
      ) : hotkey === null ? null : (
        <div style={{ maxWidth: 420 }}>
          <HotkeyField value={hotkey} onChange={(v) => void bind(v)} placeholder="Click to set a hotkey" />
        </div>
      )}
      {error && <div style={{ color: '#ff6b6b', marginTop: 6 }}>{error}</div>}
    </div>
  )
}

// --- Room priority ----------------------------------------------------------

function RoomRow({ f, rank, wanted }: { f: RoomFamily; rank: number; wanted: boolean }) {
  const [hover, setHover] = useState(false)
  const [t1, t2, t3] = familyRooms(f)
  return (
    // No opacity on this wrapper: it would also fade the tooltip and put it
    // under the rows that follow.
    <span
      style={{ position: 'relative', zIndex: hover ? 50 : 'auto' }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <span style={{ color: dim, marginRight: 6 }}>{rank}.</span>
      <span style={{ color: wanted ? undefined : dim }}>{t3}</span>
      {hover && (
        <span
          style={{
            position: 'absolute',
            left: 0,
            top: '100%',
            marginTop: 6,
            zIndex: 50,
            width: 340,
            padding: '8px 10px',
            borderRadius: 6,
            // Solid: Scalpel's theme backgrounds are translucent.
            background: '#14171d',
            color: '#e8e8e8',
            border: `1px solid ${accent}`,
            boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
            lineHeight: 1.45,
            pointerEvents: 'none',
            whiteSpace: 'normal',
          }}
        >
          <span style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>{t3}</span>
          <span style={{ display: 'block', color: '#9aa0a8', fontSize: 11, marginBottom: 6 }}>
            Tier 1 {t1} → tier 2 {t2} → tier 3 {t3}
          </span>
          <span style={{ display: 'block' }}>{ROOM_INFO[f]}</span>
          {!wanted && (
            <span style={{ display: 'block', color: '#9aa0a8', marginTop: 6, fontSize: 11 }}>Below the line: the advice ignores it.</span>
          )}
        </span>
      )}
    </span>
  )
}

const POWER_OPTIONS: { value: PowerStruggle; label: string; text: string }[] = [
  {
    value: 'upgrade',
    label: '1: non-resident kills add a tier',
    text: 'An upgrade goes two tiers: tier 1 straight to tier 3 (the panel still names the next tier).',
  },
  {
    value: 'change',
    label: '2: resident kills add their tier',
    text: "A change keeps the old room's tier: changing a tier 1 room gives a tier 2 room.",
  },
  { value: 'off', label: 'Not allocated', text: 'Upgrades add one tier; a change gives a tier 1 room.' },
]

function AtlasBox({ ctx }: { ctx: ScalpelPluginContext }) {
  const [power, setPower] = useState<PowerStruggle | null>(null)
  useEffect(() => {
    void loadConfig(ctx).then((c) => setPower(c.powerStruggle))
  }, [])
  const set = (v: PowerStruggle) => {
    setPower(v)
    void ctx.storage.set(STORAGE_POWER_STRUGGLE, v)
  }
  return (
    <div style={box}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Atlas: Power Struggle</div>
      <div style={{ color: dim, marginBottom: 8, lineHeight: 1.5 }}>
        Which option of the <b>Consolidation of Power</b> notable you have allocated. The advice and the tier 3 chances count with it.
      </div>
      {power && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 520 }}>
          {POWER_OPTIONS.map((o) => (
            <label key={o.value} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
              <input type="radio" name="power-struggle" checked={power === o.value} onChange={() => set(o.value)} style={{ marginTop: 3 }} />
              <span>
                <span style={{ display: 'block' }}>{o.label}</span>
                <span style={{ display: 'block', color: dim, fontSize: 11 }}>{o.text}</span>
              </span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

function PriorityBox({ ctx }: { ctx: ScalpelPluginContext }) {
  const [cfg, setCfg] = useState<Config | null>(null)
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)

  useEffect(() => {
    void loadConfig(ctx).then(setCfg)
  }, [])

  const save = (next: Config) => {
    setCfg(next)
    void ctx.storage.set(STORAGE_ORDER, next.order)
    void ctx.storage.set(STORAGE_WANTED, next.wanted)
  }
  const items = cfg ? toItems(cfg) : []
  const reorder = (from: number, to: number) => {
    if (from !== to && to >= 0 && to < items.length) save(fromItems(move(items, from, to), cfg!))
  }

  return (
    <div style={box}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Room priority</div>
      <div style={{ color: dim, marginBottom: 8, lineHeight: 1.5 }}>
        Drag to reorder (or use the arrows), most wanted first. Rooms above the line are wanted: the advice kills the architect whose result
        is highest here, prefers an upgrade within a family, skips rooms that can no longer reach tier 3, and links every wanted room to the
        Entrance. Rooms below the line do not matter; drag the line to move the cut. Hover a room to see what it does.
      </div>
      {cfg && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 420 }}>
          {items.map((item, i) => {
            const isCut = item === CUT
            const highlight = over === i && dragging !== null && dragging !== i
            const rank = i + (i > cfg.wanted ? 0 : 1)
            return (
              <div
                key={item}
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
                  gridTemplateColumns: '14px 1fr 18px 18px',
                  alignItems: 'center',
                  gap: 6,
                  padding: isCut ? '2px 6px' : '4px 6px',
                  borderRadius: 4,
                  background: isCut ? 'transparent' : 'var(--bg, #0c0e12)',
                  border: `1px ${isCut ? 'dashed' : 'solid'} ${highlight || isCut ? accent : 'var(--border, #2a2f38)'}`,
                  opacity: dragging === i ? 0.5 : 1,
                  cursor: 'grab',
                }}
              >
                <span style={{ color: dim, letterSpacing: -2 }}>⋮⋮</span>
                {isCut ? (
                  <span style={{ color: accent, fontSize: 11, letterSpacing: 1, textAlign: 'center' }}>WANTED ▲ · ▼ IGNORED</span>
                ) : (
                  <RoomRow f={item} rank={rank} wanted={i < cfg.wanted} />
                )}
                <button
                  type="button"
                  title="Move up"
                  disabled={i === 0}
                  onClick={() => reorder(i, i - 1)}
                  style={{ ...iconButton, opacity: i === 0 ? 0.3 : 1 }}
                >
                  ▲
                </button>
                <button
                  type="button"
                  title="Move down"
                  disabled={i === items.length - 1}
                  onClick={() => reorder(i, i + 1)}
                  style={{ ...iconButton, opacity: i === items.length - 1 ? 0.3 : 1 }}
                >
                  ▼
                </button>
              </div>
            )
          })}
          <div style={{ display: 'flex', gap: 16, marginTop: 4 }}>
            <button type="button" onClick={() => save({ ...cfg, order: [...DEFAULT_CONFIG.order], wanted: DEFAULT_CONFIG.wanted })} style={linkButton}>
              Reset to defaults
            </button>
            <button type="button" onClick={() => ctx.openExternal('https://www.poewiki.net/wiki/Incursion_room')} style={linkButton}>
              Room details on poewiki
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// --- Tab ----------------------------------------------------------------------

/** Scalpel's Settings → Developer → Developer mode, kept up to date. */
function useDeveloperMode(): boolean {
  const [dev, setDev] = useState(false)
  useEffect(() => {
    const api = hostApi()
    if (!api) return
    void api
      .getSettings()
      .then((s) => setDev(s.developerMode === true))
      .catch(() => undefined)
    return api.onSettingUpdated?.((key, value) => {
      if (key === 'developerMode') setDev(value === true)
    })
  }, [])
  return dev
}

export function Panel({ ctx }: { ctx: ScalpelPluginContext }) {
  const [last, setLast] = useState<LastLog | null>(null)
  const dev = useDeveloperMode()
  const reloadLog = () =>
    void ctx.storage
      .get<LastLog>(STORAGE_LAST_LOG)
      .then(setLast)
      .catch(() => undefined)
  useEffect(reloadLog, [])

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto', height: '100%' }}>
      <HotkeyBox ctx={ctx} />
      <AtlasBox ctx={ctx} />
      <PriorityBox ctx={ctx} />
      {/* What the last overlay run saw: for troubleshooting, developer mode only. */}
      {dev && (
        <div style={box}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontWeight: 600 }}>Last reading</span>
            <button type="button" onClick={reloadLog} style={linkButton}>
              Refresh
            </button>
          </div>
          {last ? (
            <>
              <div style={{ color: dim, marginBottom: 6 }}>{new Date(last.at).toLocaleString()}</div>
              <pre style={{ margin: 0, fontSize: 11, whiteSpace: 'pre-wrap', userSelect: 'text' }}>{last.log.join('\n')}</pre>
            </>
          ) : (
            <div style={{ color: dim }}>No reading yet.</div>
          )}
        </div>
      )}
    </div>
  )
}
