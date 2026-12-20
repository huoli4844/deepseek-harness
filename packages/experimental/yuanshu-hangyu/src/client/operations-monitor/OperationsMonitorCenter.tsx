/** 运营监控中心入口：用一个菜单承载「运营工作台」与「态势大屏」两种使用模式。 */

import { useCallback, useEffect, useState } from 'react'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { MonitorCenter } from '../monitor-center/MonitorCenter.tsx'
import { HangyuPanel } from '../HangyuPanel.tsx'
import type { HangyuLocaleKey } from '../locales.ts'
import css from './operations-monitor.module.css'

/** 统一运营监控入口属性；旧版监控页保留原样，仅作为态势大屏挂载。 */
export interface OperationsMonitorCenterProps {
  readonly onReturn: () => void
  readonly useDestination?: SnapshotSelectorHook<string | undefined>
}

type MonitorMode = 'workbench' | 'screen'

const MODE_OPTIONS: readonly {
  readonly id: MonitorMode
  readonly labelKey: HangyuLocaleKey
  readonly hintKey: HangyuLocaleKey
}[] = [
  { id: 'workbench', labelKey: 'operations.mode.workbench', hintKey: 'operations.mode.workbenchHint' },
  { id: 'screen', labelKey: 'operations.mode.screen', hintKey: 'operations.mode.screenHint' },
]

/** 渲染统一运营监控中心并在两种使用模式间切换。 */
export function OperationsMonitorCenter({ onReturn, useDestination }: OperationsMonitorCenterProps) {
  const t = useLocaleText()
  const destination = useDestination?.(value => value)
  const [mode, setMode] = useState<MonitorMode>('workbench')
  const [screenMounted, setScreenMounted] = useState(false)

  useEffect(() => {
    if (destination === undefined) return
    setMode('screen')
    setScreenMounted(true)
  }, [destination])

  const selectMode = useCallback((next: MonitorMode) => {
    setMode(next)
    if (next === 'screen') setScreenMounted(true)
  }, [])

  const selectWorkbench = useCallback(() => { selectMode('workbench') }, [selectMode])
  const selectScreen = useCallback(() => { selectMode('screen') }, [selectMode])

  const modeControls = (
    <>
      <span className={css.barLabel}>{t('operations.mode.label')}</span>
      <div className={css.modeSwitch} role="group" aria-label={t('operations.mode.label')}>
        {MODE_OPTIONS.map(option => (
          <button
            key={option.id}
            type="button"
            title={t(option.hintKey)}
            className={`${css.modeButton}${mode === option.id ? ` ${css.modeButtonActive}` : ''}`}
            aria-pressed={mode === option.id}
            onClick={option.id === 'workbench' ? selectWorkbench : selectScreen}
          >
            {t(option.labelKey)}
          </button>
        ))}
      </div>
    </>
  )

  return (
    <div className={css.hub}>
      {mode === 'screen' ? (
        <header className={css.bar}>
          {modeControls}
          <div className={css.barMeta}>
            <span className={css.demoBadge}>{t('operations.demoScenario')}</span>
            <span className={css.dataNote}>{t('operations.noLiveData')}</span>
          </div>
        </header>
      ) : null}
      <div className={css.content}>
        <div className={css.pane} hidden={mode !== 'workbench'}>
          <MonitorCenter {...(mode === 'workbench' ? { toolbarLeading: modeControls } : {})} />
        </div>
        {screenMounted ? (
          <div className={css.pane} hidden={mode !== 'screen'}>
            <HangyuPanel
              onReturn={onReturn}
              {...(useDestination === undefined ? {} : { useDestination })}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}
