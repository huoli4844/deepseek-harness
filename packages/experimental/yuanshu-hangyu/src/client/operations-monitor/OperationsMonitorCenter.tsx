/** 运营监控中心入口：用一个菜单承载「运营工作台」与「态势大屏」两种使用模式。 */

import { useCallback, useEffect, useState } from 'react'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import { MonitorCenter } from '../monitor-center/MonitorCenter.tsx'
import { HangyuPanel } from '../HangyuPanel.tsx'
import css from './operations-monitor.module.css'

/** 统一运营监控入口属性；旧版监控页保留原样，仅作为态势大屏挂载。 */
export interface OperationsMonitorCenterProps {
  readonly onReturn: () => void
  readonly useDestination?: SnapshotSelectorHook<string | undefined>
}

type MonitorMode = 'workbench' | 'screen'

const MODE_OPTIONS: readonly { readonly id: MonitorMode; readonly label: string; readonly hint: string }[] = [
  { id: 'workbench', label: '运营工作台', hint: '日常值班、异常定位与任务跟进' },
  { id: 'screen', label: '态势大屏', hint: '原运营监控中心，保留全局态势大屏' },
]

/** 渲染统一运营监控中心并在两种使用模式间切换。 */
export function OperationsMonitorCenter({ onReturn, useDestination }: OperationsMonitorCenterProps) {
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
      <span className={css.barLabel}>监控模式</span>
      <div className={css.modeSwitch} role="group" aria-label="监控模式">
        {MODE_OPTIONS.map(option => (
          <button
            key={option.id}
            type="button"
            title={option.hint}
            className={`${css.modeButton}${mode === option.id ? ` ${css.modeButtonActive}` : ''}`}
            aria-pressed={mode === option.id}
            onClick={option.id === 'workbench' ? selectWorkbench : selectScreen}
          >
            {option.label}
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
            <span className={css.demoBadge}>演示场景</span>
            <span className={css.dataNote}>未接入实时业务数据</span>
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
