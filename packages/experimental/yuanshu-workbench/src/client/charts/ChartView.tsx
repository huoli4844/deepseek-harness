/** 图表容器只处理生命周期，重型图表引擎在首次显示时加载。 */
import { memo, useEffect, useRef } from 'react'
import type { ChartSpec } from './model.ts'
import css from './chart.module.css'

/** 受控图表展示组件；业务数据由外部投影后传入。 */
export const ChartView = memo(function ChartView({ spec, onDataClick }: {
  readonly spec: ChartSpec
  readonly onDataClick?: (index: number) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const clickHandler = useRef(onDataClick)
  clickHandler.current = onDataClick
  const specSignature = JSON.stringify(spec)
  useEffect(() => {
    const element = root.current
    if (!element) return
    let active = true
    let release: (() => void) | undefined
    void import('./chart-runtime.ts').then(({ mountChart }) => {
      if (active) release = mountChart(element, spec, (index) => { clickHandler.current?.(index) })
    })
    return () => { active = false; release?.() }
  }, [specSignature])
  return <div className={css.chart} ref={root} role="img" aria-label={spec.title} tabIndex={0} />
}, (previous, next) => previous.onDataClick === next.onDataClick
  && JSON.stringify(previous.spec) === JSON.stringify(next.spec))
