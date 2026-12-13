/** 三种工作台窗口模式与快捷键的设置入口。 */
import { useState } from 'react'
import { switchWindowMode, useWindowMode, type WindowMode } from './desktop-window-mode.ts'
import { WindowModeShortcuts } from './WindowModeShortcuts.tsx'
import css from './WindowModeSettings.module.css'

/** 模式切换由桌面宿主执行，失败时在当前页展示原因。 */
export function WindowModeSettings() {
  const windowMode = useWindowMode()
  const [modeError, setModeError] = useState('')
  const chooseMode = (mode: WindowMode) => {
    setModeError('')
    void switchWindowMode(mode).catch((error: unknown) => {
      setModeError(error instanceof Error ? error.message : '窗口切换失败')
    })
  }
  return <section className={css.section} aria-label="工作台模式设置">
    <div className={css.positions} role="group" aria-label="工作台模式">
      <span>工作台模式</span>
      {windowMode.available ? ([['workbench', '完整工作台'], ['chat', '极简对话'], ['pet', '数字人小窗']] as const)
        .map(([mode, label]) => <button key={mode} type="button" aria-pressed={windowMode.mode === mode}
          onClick={() => { chooseMode(mode) }}>{label}</button>) : <span>仅桌面应用支持独立窗口</span>}
    </div>
    {modeError && <p role="alert">{modeError}</p>}
    {windowMode.available && <WindowModeShortcuts />}
  </section>
}
