import type { DesktopFileActions } from '@deepseek-ai/dsh-client-ui-file-actions/types'
/** Typed preload operations exposed only by the Electron shell. */

export type { DesktopChannelState, DesktopChannelChangeResult } from '@deepseek-ai/dsh-client-ui-settings-general/types'
import type { DesktopChannelBridge, DesktopChannelState } from '@deepseek-ai/dsh-client-ui-settings-general/types'
import type { DesktopKeyboardApi, DesktopShortcutsApi } from '@deepseek-ai/dsh-client-shortcuts/protocol'
import type { IpcMainInvokeEvent } from 'electron'
import type { DesktopBrowserBridge } from '@deepseek-ai/dsh-client-ui-sidebar-browser/types'
import type { DesktopFileDrag } from '@deepseek-ai/dsh-util-file-drag'
import type { SharedTextureClientExport } from '@deepseek-ai/dsh-shared-texture/types'
import type { PetWindowEdge } from './pet-window-placement.ts'

/** IPC channel names kept private to the desktop application bundle. */
export const DESKTOP_IPC = {
  fileSave: 'dsh-desktop:file-save',
  fileOpen: 'dsh-desktop:file-open',
  clipboardImageRead: 'dsh-desktop:clipboard-image-read',
  shortcutsInput: 'dsh-desktop:shortcuts-input',
  shortcutsCloseWindow: 'dsh-desktop:shortcuts-close-window',
  shortcutsGet: 'dsh-desktop:shortcuts-get',
  shortcutsEdit: 'dsh-desktop:shortcuts-edit',
  shortcutsChanged: 'dsh-desktop:shortcuts-changed',
  shortcutsRecording: 'dsh-desktop:shortcuts-recording',
  boot: 'dsh-desktop:boot',
  enterWorkspace: 'dsh-desktop:enter-workspace',
  avatarVoiceToggle: 'dsh-desktop:avatar-voice-toggle',
  avatarSpeech: 'dsh-desktop:avatar-speech',
  avatarStream: 'dsh-desktop:avatar-stream',
  avatarPcm: 'dsh-desktop:avatar-pcm',
  onboardingActive: 'dsh-desktop:onboarding-active',
  onboardingApiKey: 'dsh-desktop:onboarding-api-key',
  bootFailed: 'dsh-desktop:boot-failed',
  browserAcquire: 'dsh-desktop:browser-acquire',
  browserRelease: 'dsh-desktop:browser-release',
  browserOpenRequested: 'dsh-desktop:browser-open-requested',
  directoryPick: 'dsh-desktop:directory-pick',
  fileDragPrepare: 'dsh-desktop:file-drag-prepare',
  fileDragCancel: 'dsh-desktop:file-drag-cancel',
  fileDragStart: 'dsh-desktop:file-drag-start',
  fileDragRelease: 'dsh-desktop:file-drag-release',
  deviceInfo: 'dsh-desktop:device-info',
  localeBootstrap: 'dsh-desktop:locale-bootstrap',
  localeChanged: 'dsh-desktop:locale-changed',
  updatesChannelGet: 'dsh-desktop:updates-channel-get',
  updatesChannelSet: 'dsh-desktop:updates-channel-set',
  updatesChannelUnlock: 'dsh-desktop:updates-channel-unlock',
  updatesChannelChanged: 'dsh-desktop:updates-channel-changed',
  updatesStatus: 'dsh-desktop:updates-status',
  updatesCheck: 'dsh-desktop:updates-check',
  updatesOpen: 'dsh-desktop:updates-open',
  updatesPresentation: 'dsh-desktop:updates-presentation',
  nativeThemeSet: 'dsh-desktop:native-theme-set',
  windowFullscreen: 'dsh-desktop:window-fullscreen',
  windowsAppearance: 'dsh-desktop:windows-appearance',
  linuxMaximized: 'dsh-desktop:linux-maximized',
  linuxCaption: 'dsh-desktop:linux-caption',
  windowsMenu: 'dsh-desktop:windows-menu',
  terminalSelectAll: 'dsh-desktop:terminal-select-all',
  sharedTexture: 'dsh-desktop:shared-texture',
  sharedTextureImported: 'dsh-desktop:shared-texture-imported',
  sharedTextureReleased: 'dsh-desktop:shared-texture-released',
  windowModeSet: 'dsh-desktop:window-mode-set',
  petWindowMove: 'dsh-desktop:pet-window-move',
  petWindowExpand: 'dsh-desktop:pet-window-expand',
  windowModeShortcutsGet: 'dsh-desktop:window-mode-shortcuts-get',
  windowModeShortcutsSet: 'dsh-desktop:window-mode-shortcuts-set',
  windowModeShortcutsReset: 'dsh-desktop:window-mode-shortcuts-reset',
  windowModeShortcutsRecording: 'dsh-desktop:window-mode-shortcuts-recording',
} as const

/** 元枢工作台的桌面窗口外形。 */
export type DesktopWindowMode = 'workbench' | 'chat' | 'pet'

/** 系统级窗口模式快捷键及被系统占用的项目。 */
export interface WindowModeShortcutSnapshot {
  readonly platform: 'macos' | 'windows'
  readonly bindings: Readonly<Record<DesktopWindowMode, string>>
  readonly unavailable: readonly DesktopWindowMode[]
}

/** Desktop release update state rendered by desktop-owned UI. */
export type DesktopUpdatePreparationFailureKind = 'stop-failed' | 'tasks-unavailable' | 'fullscreen-timeout'

export interface DesktopUpdateState {
  readonly phase: 'idle' | 'checking' | 'available' | 'downloading' | 'verifying' | 'installing' | 'ready' | 'error'
  readonly version?: string
  /** Highest release version reported by the update source for this check, even when not newer. */
  readonly latestVersion?: string
  /** Release title reported by the update source. */
  readonly releaseName?: string
  /** Release description reported by the update source. */
  readonly releaseNotes?: string
  readonly message?: string
  /** Main-owned diagnostics without subprocess output or credentials; hidden until expanded. */
  readonly technicalDetails?: string
  readonly percent?: number
  readonly failedOperation?: 'check' | 'download' | 'install' | 'configuration' | 'unavailable' | 'development'
  /** Main-owned preparation cause; UI wording is selected by the active locale. */
  readonly preparationFailure?: DesktopUpdatePreparationFailureKind
  /** Current filesystem failure, independent of previous cache cleanup attempts. */
  readonly downloadFailure?: 'space' | 'permission' | 'busy'
}

/** Classified failure copy selected by the Web locale without exposing raw updater diagnostics. */
export type DesktopUpdateFailureKind =
  | 'configuration'
  | 'check'
  | 'check-network'
  | 'unavailable'
  | 'development'
  | 'download'
  | 'download-network'
  | 'download-space'
  | 'download-permission'
  | 'download-busy'
  | 'install'
  | 'install-network'
  | 'stop-failed'
  | 'tasks-unavailable'
  | 'fullscreen-timeout'

/** Semantic status content; actions open main-process confirmation dialogs only. */
export interface DesktopUpdatePresentation {
  readonly phase: DesktopUpdateState['phase']
  /** Installed Desktop application version, independent of the update target. */
  readonly currentVersion?: string
  readonly version?: string
  /** Highest release version reported by the update source for this check, even when not newer. */
  readonly latestVersion?: string
  /** Release title reported by the update source. */
  readonly releaseName?: string
  /** Release description reported by the update source. */
  readonly releaseNotes?: string
  readonly percent?: number
  readonly failure?: DesktopUpdateFailureKind
  readonly configurationError?: DesktopChannelState['error']
}

/** Product documents cannot supply update versions, package URLs, or installation authorization. */
export interface DshDesktopProductApi {
  /** 本机中文音频合成，传入空值可打断正在合成的句子。 */
  readonly avatarSpeech?: (text: string | null, avatar?: string) => Promise<Uint8Array | null>
  readonly avatarStream?: (text: string, avatar: string, onPcm: (pcm: Uint8Array) => void) => Promise<boolean>
  readonly fileActions: DesktopFileActions
  readonly protocolVersion: 1
  /** 切换工作台、极简对话与桌宠窗口。 */
  readonly windowMode: {
    readonly current: DesktopWindowMode
    set(mode: DesktopWindowMode): Promise<void>
    movePet(x: number, y: number): Promise<PetWindowEdge>
    expandPet(expanded: boolean): Promise<void>
    shortcuts(): Promise<WindowModeShortcutSnapshot>
    setShortcut(mode: DesktopWindowMode, accelerator: string): Promise<WindowModeShortcutSnapshot>
    resetShortcut(mode: DesktopWindowMode): Promise<WindowModeShortcutSnapshot>
    recording(active: boolean): Promise<void>
  }
  readonly browser: DesktopBrowserBridge
  readonly fileDrag: DesktopFileDrag
  readonly keyboard: DesktopKeyboardApi
  readonly shortcuts: DesktopShortcutsApi
  /**
   * Local machine description for the feedback questionnaire.
   * @returns `name=value` fields separated by `; `, with no hostname, user name, or serial number.
   */
  deviceInfo(): Promise<string>
  /**
   * Textures the Desktop Host presents in this window; see {@link SharedTextureClientExport}. Desktop-internal: frame
   * forwarding consumes it for the document's whole life, so plugins use frame forwarding instead.
   */
  readonly textures: SharedTextureClientExport
  readonly updates: {
    readonly channels: DesktopChannelBridge
    status(): Promise<DesktopUpdatePresentation>
    check(): Promise<DesktopUpdatePresentation>
    open(): Promise<void>
    subscribe(listener: (state: DesktopUpdatePresentation) => void): () => void
  }
}

/** Scheme of Desktop-owned application documents. */
export const SCHEME = 'dsh-app'

/**
 * Web-login mode (`DSH_DESKTOP_WEB_LOGIN=1`): the Host origin serving the
 * workspace document. Its pages run the same preload and product bridges as
 * the dsh-app document, so their IPC is accepted alongside `dsh-app://app`.
 * The main-frame navigation guard keeps every other origin out of the window;
 * guest frames (webviews/iframes) run no preload and cannot call these APIs.
 */
let webLoginSenderOrigin: string | undefined

/**
 * Register (or clear) the web-login Host origin whose pages may call Desktop IPC.
 * @param origin - the Host origin (e.g. `http://127.0.0.1:3000`), or undefined to clear.
 */
export function allowWebLoginSender(origin: string | undefined): void {
  webLoginSenderOrigin = origin
}

/**
 * Whether a frame URL names a trusted Desktop application document: the
 * dsh-app shell, or in web-login mode the registered Host origin.
 * @param raw - the frame URL.
 * @returns true when the frame may drive Desktop IPC.
 */
export function isAllowedApplicationUrl(raw: string): boolean {
  let url: URL
  try { url = new URL(raw) } catch { return false }
  if (webLoginSenderOrigin !== undefined && (url.protocol === 'https:' || url.protocol === 'http:')
    && url.origin === webLoginSenderOrigin) return true
  return url.protocol === `${SCHEME}:` && (url.hostname === 'app' || url.hostname === 'shell')
}

/**
 * Reject IPC outside the allowed Desktop document origins.
 * @param event - IPC caller whose frame URL supplies the origin.
 * @param hostnames - Desktop document hosts allowed for this operation.
 */
export function assertDesktopSender(event: IpcMainInvokeEvent, hostnames: readonly string[]): void {
  const senderFrame = event.senderFrame
  if (senderFrame === null) throw new Error('dsh desktop: rejected IPC without a sender frame')
  let url: URL
  try { url = new URL(senderFrame.url) } catch { throw new Error('dsh desktop: rejected IPC with an unreadable frame URL') }
  const webLoginDocument = webLoginSenderOrigin !== undefined
    && (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === webLoginSenderOrigin
  if (!webLoginDocument && (url.protocol !== `${SCHEME}:` || !hostnames.includes(url.hostname))) {
    throw new Error('dsh desktop: rejected IPC from an unowned renderer')
  }
}
