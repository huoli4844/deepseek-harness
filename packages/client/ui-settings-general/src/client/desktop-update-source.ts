/** Client-owned observation of the optional Desktop preload. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { DesktopUpdateBridge, DesktopUpdatePresentation, DesktopUpdateView } from '../types.ts'

/** Owns one preload subscription across both sidebar locations. */
export class DesktopUpdateSource {
  /** Framework-observed carrier status shared by both sidebar controls. */
  readonly store = createSnapshotStore<DesktopUpdateView>({ failed: false, opening: false })
  private live = true
  private received = false
  private openingOperation: symbol | undefined
  private checkingOperation: Promise<DesktopUpdatePresentation | undefined> | undefined
  private readonly unsubscribe: (() => void) | undefined

  /** @param bridge - Optional isolated Electron API, absent in ordinary browsers. */
  constructor(private readonly bridge: DesktopUpdateBridge | undefined) {
    this.unsubscribe = bridge?.subscribe((presentation) => {
      if (!this.live) return
      this.received = true
      const previous = this.store.getSnapshot()
      const startedDownload = presentation.phase === 'downloading' && previous.presentation?.phase !== 'downloading'
      if (startedDownload) this.openingOperation = undefined
      this.store.set({ ...previous, presentation, failed: false, opening: startedDownload ? false : previous.opening })
    })
    void bridge?.status().then((presentation) => {
      if (this.live && !this.received) this.store.set({ ...this.store.getSnapshot(), presentation })
    }, () => {
      if (this.live && !this.received) this.store.set({ ...this.store.getSnapshot(), failed: true })
    })
  }

  /** Invoke one user action; subsequent clicks join the shell-owned operation. */
  open(): void {
    if (!this.live || this.bridge === undefined) return
    const state = this.store.getSnapshot()
    if (state.opening || (state.presentation !== undefined && state.presentation.configurationError === undefined
      && ['checking', 'verifying', 'installing'].includes(state.presentation.phase))) return
    const operation = Symbol()
    this.openingOperation = operation
    this.store.set({ ...state, opening: true })
    void this.bridge.open().catch(() => {
      if (this.live && this.openingOperation === operation) this.store.set({ ...this.store.getSnapshot(), failed: true })
    }).finally(() => {
      if (this.live && this.openingOperation === operation) {
        this.openingOperation = undefined
        this.store.set({ ...this.store.getSnapshot(), opening: false })
      }
    })
  }

  /**
   * Trigger one manual update check and publish its resulting presentation.
   * @returns The resulting presentation, or undefined when the bridge cannot check updates.
   */
  check(): Promise<DesktopUpdatePresentation | undefined> {
    const bridge = this.bridge
    if (!this.live || bridge?.check === undefined) return Promise.resolve(undefined)
    if (this.checkingOperation !== undefined) return this.checkingOperation
    const operation = bridge.check().then((presentation) => {
      if (this.live) {
        this.received = true
        this.store.set({ ...this.store.getSnapshot(), presentation, failed: false })
      }
      return presentation
    }, (error: unknown) => {
      if (this.live) this.store.set({ ...this.store.getSnapshot(), failed: true })
      throw error
    }).finally(() => {
      if (this.checkingOperation === operation) this.checkingOperation = undefined
    })
    this.checkingOperation = operation
    return operation
  }

  /** Detach the carrier and ignore any pending status or action completion. */
  dispose(): void { this.live = false; this.unsubscribe?.() }
}
