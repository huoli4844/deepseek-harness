/** 图表容器只处理生命周期，重型图表引擎在首次显示时加载。 */
import { memo, useEffect, useRef } from 'react'
import type { ChartSpec } from './model.ts'
import css from './chart.module.css'

/** 受控图表展示组件；业务数据由外部投影后传入。 */
export const ChartView = memo(function ChartView({ spec }: { readonly spec: ChartSpec }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = root.current
    if (!element) return
    let active = true
    let release: (() => void) | undefined
    void import('./chart-runtime.ts').then(({ mountChart }) => {
      if (active) release = mountChart(element, spec)
    })
    return () => { active = false; release?.() }
  }, [spec])
  return <div className={css.chart} ref={root} role="img" aria-label={spec.title} tabIndex={0} />
}, (previous, next) => JSON.stringify(previous.spec) === JSON.stringify(next.spec))
