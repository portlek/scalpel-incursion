import type { RegisterOverlayOptions, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createRoot } from 'react-dom/client'
import { mountOverlay } from './overlay'
import { Panel } from './Panel'

/** A stepped pyramid (the temple). */
export const ICON =
  '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round">' +
  '<path d="M18 10h12v8H18zM12 18h24v10H12zM6 28h36v12H6z"/><path d="M21 40v-6h6v6"/></svg>'

export default function activate(ctx: ScalpelPluginContext): void {
  ctx.registerTab({
    label: 'Incursion',
    icon: ICON,
    render: (container) => {
      container.style.cssText = 'height:100%;min-height:0;overflow:hidden;color:var(--text, #e8e6e3);font-size:12px'
      const root = createRoot(container)
      root.render(<Panel ctx={ctx} />)
      return () => root.unmount()
    },
  })

  // dismissOnEscape is newer than the published SDK types (Scalpel 1.0.7 has it):
  // Esc closes the temple window in game, so it closes the badge too.
  const opts: RegisterOverlayOptions & { dismissOnEscape?: boolean } = {
    title: 'Incursion Helper',
    icon: ICON,
    hotkeyLabel: 'Toggle Incursion Helper',
    mode: 'annotation',
    dismissOnEscape: true,
  }
  ctx.registerOverlay(opts, (container) => mountOverlay(ctx, container))
}
