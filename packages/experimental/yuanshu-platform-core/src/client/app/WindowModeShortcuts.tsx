/** 三种窗口模式的快捷键设置容器；录制结果由桌面宿主验证和持久化。 */
import { useEffect, useState, type KeyboardEvent } from 'react'
import { IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from './page-api.ts'
import type { WindowMode } from './desktop-window-mode.ts'
import { displayWindowShortcut, shortcutFromKey, type WindowShortcutSnapshot } from './window-shortcut-model.ts'
import { loadWindowShortcuts, resetWindowShortcut, saveWindowShortcut, setWindowShortcutRecording } from './window-shortcut-source.ts'
import css from './WindowModeSettings.module.css'

const modes: readonly WindowMode[] = ['workbench', 'chat', 'pet']

/** 用键盘直接录制，冲突和系统占用由宿主返回明确错误。 */
export function WindowModeShortcuts({ t }: { readonly t: WorkbenchT }) {
  const [snapshot, setSnapshot] = useState<WindowShortcutSnapshot>()
  const [recording, setRecording] = useState<WindowMode>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => loadWindowShortcuts(t)).then((value) => { if (active) setSnapshot(value) },
      (reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : t('windowMode.shortcuts.loadFailed')) })
    return () => { active = false }
  }, [t])
  useEffect(() => () => { void setWindowShortcutRecording(false, t).catch(() => {}) }, [t])
  const stopRecording = () => {
    setRecording(undefined)
    void setWindowShortcutRecording(false, t).then(() => loadWindowShortcuts(t)).then(setSnapshot).catch(() => {})
  }
  const beginRecording = (mode: WindowMode) => {
    setError('')
    void setWindowShortcutRecording(true, t).then(() => { setRecording(mode) }, (reason: unknown) => {
      setError(reason instanceof Error ? reason.message : t('windowMode.shortcuts.recordFailed'))
    })
  }
  const change = (mode: WindowMode, value?: string) => {
    setBusy(true)
    setError('')
    const operation = Promise.resolve().then(() => value === undefined
      ? resetWindowShortcut(mode, t) : saveWindowShortcut(mode, value, t))
    void operation.then(setSnapshot, (reason: unknown) => {
      setError(reason instanceof Error ? reason.message : t('windowMode.shortcuts.saveFailed'))
    }).finally(() => { setBusy(false); stopRecording() })
  }
  const record = (event: KeyboardEvent<HTMLButtonElement>, mode: WindowMode) => {
    event.preventDefault()
    event.stopPropagation()
    if (event.key === 'Escape') { stopRecording(); return }
    if (snapshot === undefined) return
    const value = shortcutFromKey(event.nativeEvent, snapshot.platform)
    if (value === null) { setError(t('windowMode.shortcuts.invalidCombo')); return }
    if (modes.some(other => other !== mode && snapshot.bindings[other] === value)) {
      setError(t('windowMode.shortcuts.conflict'))
      return
    }
    change(mode, value)
  }
  if (snapshot === undefined) return error ? <p role="alert">{error}</p> : <p>{t('windowMode.shortcuts.loading')}</p>
  return <div className={css.shortcutSection}>
    <h3>{t('windowMode.shortcuts.title')}</h3>
    {modes.map((mode) => {
      const label = t(`windowMode.${mode}`)
      return <div key={mode} className={css.shortcutRow}>
        <span>{label}</span>
        <button type="button" className={css.shortcutKey} disabled={busy}
          aria-label={t('windowMode.shortcuts.set', { mode: label })}
          onClick={() => { beginRecording(mode) }}
          onKeyDown={(event) => { if (recording === mode) record(event, mode) }}>
          {recording === mode ? t('windowMode.shortcuts.pressNew') : displayWindowShortcut(snapshot.bindings[mode], snapshot.platform)}
        </button>
        <button type="button" className={css.shortcutReset} disabled={busy} title={t('windowMode.shortcuts.restore', { mode: label })}
          aria-label={t('windowMode.shortcuts.restore', { mode: label })} onClick={() => { change(mode) }}>
          <IconRefreshOutlineRegular size={14} />
        </button>
        {snapshot.unavailable.includes(mode) && <small>{t('windowMode.shortcuts.reserved')}</small>}
      </div>
    })}
    {error && <p role="alert">{error}</p>}
  </div>
}
