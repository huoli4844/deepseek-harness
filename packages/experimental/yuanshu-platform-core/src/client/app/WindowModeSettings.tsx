/** 三种工作台窗口模式与快捷键的设置入口。 */
import { useState } from 'react'
import type { WorkbenchT } from './page-api.ts'
import { switchWindowMode, useWindowMode, type WindowMode } from './desktop-window-mode.ts'
import { WindowModeShortcuts } from './WindowModeShortcuts.tsx'
import css from './WindowModeSettings.module.css'

/** 模式切换由桌面宿主执行，失败时在当前页展示原因。 */
export function WindowModeSettings({ t }: { readonly t: WorkbenchT }) {
  const windowMode = useWindowMode()
  const [modeError, setModeError] = useState('')
  const chooseMode = (mode: WindowMode) => {
    setModeError('')
    void switchWindowMode(mode, t).catch((error: unknown) => {
      setModeError(error instanceof Error ? error.message : t('windowMode.switchFailed'))
    })
  }
  return <section className={css.section} aria-label={t('windowMode.settingsLabel')}>
    <div className={css.positions} role="group" aria-label={t('windowMode.groupLabel')}>
      <span>{t('windowMode.groupLabel')}</span>
      {windowMode.available ? (['workbench', 'chat', 'pet'] as const)
        .map(mode => <button key={mode} type="button" aria-pressed={windowMode.mode === mode}
          onClick={() => { chooseMode(mode) }}>{t(`windowMode.${mode}`)}</button>) : <span>{t('windowMode.desktopOnly')}</span>}
    </div>
    {modeError && <p role="alert">{modeError}</p>}
    {windowMode.available && <WindowModeShortcuts t={t} />}
  </section>
}
