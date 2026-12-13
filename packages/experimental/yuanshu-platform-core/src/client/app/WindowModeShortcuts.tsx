/** 三种窗口模式的快捷键设置容器；录制结果由桌面宿主验证和持久化。 */
import { useEffect, useState, type KeyboardEvent } from 'react'
import { IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WindowMode } from './desktop-window-mode.ts'
import { displayWindowShortcut, shortcutFromKey, type WindowShortcutSnapshot } from './window-shortcut-model.ts'
import { loadWindowShortcuts, resetWindowShortcut, saveWindowShortcut, setWindowShortcutRecording } from './window-shortcut-source.ts'
import css from './WindowModeSettings.module.css'

const labels: Readonly<Record<WindowMode, string>> = { workbench: '完整工作台', chat: '极简对话', pet: '数字人小窗' }
const modes: readonly WindowMode[] = ['workbench', 'chat', 'pet']

/** 用键盘直接录制，冲突和系统占用由宿主返回明确错误。 */
export function WindowModeShortcuts() {
  const [snapshot, setSnapshot] = useState<WindowShortcutSnapshot>()
  const [recording, setRecording] = useState<WindowMode>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void Promise.resolve().then(loadWindowShortcuts).then((value) => { if (active) setSnapshot(value) },
      (reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : '快捷键读取失败') })
    return () => { active = false }
  }, [])
  useEffect(() => () => { void setWindowShortcutRecording(false).catch(() => {}) }, [])
  const stopRecording = () => {
    setRecording(undefined)
    void setWindowShortcutRecording(false).then(loadWindowShortcuts).then(setSnapshot).catch(() => {})
  }
  const beginRecording = (mode: WindowMode) => {
    setError('')
    void setWindowShortcutRecording(true).then(() => { setRecording(mode) }, (reason: unknown) => {
      setError(reason instanceof Error ? reason.message : '无法开始录制快捷键')
    })
  }
  const change = (mode: WindowMode, value?: string) => {
    setBusy(true)
    setError('')
    const operation = Promise.resolve().then(() => value === undefined
      ? resetWindowShortcut(mode) : saveWindowShortcut(mode, value))
    void operation.then(setSnapshot, (reason: unknown) => { setError(reason instanceof Error ? reason.message : '快捷键保存失败') })
      .finally(() => { setBusy(false); stopRecording() })
  }
  const record = (event: KeyboardEvent<HTMLButtonElement>, mode: WindowMode) => {
    event.preventDefault()
    event.stopPropagation()
    if (event.key === 'Escape') { stopRecording(); return }
    if (snapshot === undefined) return
    const value = shortcutFromKey(event.nativeEvent, snapshot.platform)
    if (value === null) { setError('请同时按系统键和 Alt，再按字母、数字或 F1–F12；可额外按 Shift。'); return }
    if (modes.some(other => other !== mode && snapshot.bindings[other] === value)) {
      setError('该组合已用于另一种工作台模式')
      return
    }
    change(mode, value)
  }
  if (snapshot === undefined) return error ? <p role="alert">{error}</p> : <p>正在读取快捷键…</p>
  return <div className={css.shortcutSection}>
    <h3>模式快捷键</h3>
    {modes.map(mode => <div key={mode} className={css.shortcutRow}>
      <span>{labels[mode]}</span>
      <button type="button" className={css.shortcutKey} disabled={busy}
        aria-label={`设置${labels[mode]}快捷键`}
        onClick={() => { beginRecording(mode) }}
        onKeyDown={(event) => { if (recording === mode) record(event, mode) }}>
        {recording === mode ? '请按新组合…' : displayWindowShortcut(snapshot.bindings[mode], snapshot.platform)}
      </button>
      <button type="button" className={css.shortcutReset} disabled={busy} title={`恢复${labels[mode]}默认快捷键`}
        aria-label={`恢复${labels[mode]}默认快捷键`} onClick={() => { change(mode) }}>
        <IconRefreshOutlineRegular size={14} />
      </button>
      {snapshot.unavailable.includes(mode) && <small>已被系统占用</small>}
    </div>)}
    {error && <p role="alert">{error}</p>}
  </div>
}
