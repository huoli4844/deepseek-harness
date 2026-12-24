/**
 * Real-UI assembly closure. The whole layout tree hangs from the built-in
 * `root` slot, which is the only ctx-level slot render in the application.
 */
import { useSyncExternalStore, type ReactNode } from 'react'
import type { Context } from '@deepseek-ai/cordis'

/** Inputs available after the UI renderer's inject set activates. */
export interface AssemblyDeps {
  /** Client context carrying the renderer-owned Slot registry. */
  ctx: Context
}

const ROOT_ANCHOR_STYLE = { display: 'contents' } as const

/**
 * Render the current root registration. A replaced renderer mounts before the
 * replacement layout registers its root, so an empty registry keeps the root
 * anchor mounted until that registration arrives.
 * @param props - Slot registry owned by this renderer activation.
 * @returns The assembled root entry or an empty root anchor.
 */
function RootApplication({ slots }: { slots: Context['slots'] }): ReactNode {
  useSyncExternalStore(
    listener => slots.subscribe('root', listener),
    () => slots.getVersion('root'),
  )
  if (slots.entries('root').length === 0) {
    return <div data-plugin="" data-slot="root" style={ROOT_ANCHOR_STYLE} />
  }
  return <>{slots.renderSlot('root', {})}</>
}

/**
 * Build the assembled application factory.
 * @param deps - Active UI-renderer dependencies.
 * @returns Factory producing the application React tree.
 */
export function buildRenderApp(deps: AssemblyDeps): () => ReactNode {
  const { ctx } = deps
  return () => {
    if (ctx.get('slots') === undefined) throw new Error('ui-renderer: slots service is unavailable')
    return <RootApplication slots={ctx.slots} />
  }
}
