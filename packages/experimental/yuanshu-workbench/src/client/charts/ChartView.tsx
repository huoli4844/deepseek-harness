/** 图表容器只处理生命周期，重型图表引擎在首次显示时加载。 */
import { memo, useEffect, useRef } from 'react'
import type { ChartSpec } from './model.ts'
import css from './chart.module.css'

/** 受控图表展示组件；业务数据由外部投影后传入。 */
export const ChartView = memo(function ChartView({ spec, onDataClick, onZoomStep, exportRequest }: {
  readonly spec: ChartSpec
  readonly onDataClick?: (index: number) => void
  readonly onZoomStep?: (direction: -1 | 1) => void
  readonly exportRequest?: number
}) {
  const root = useRef<HTMLDivElement>(null)
  const clickHandler = useRef(onDataClick)
  clickHandler.current = onDataClick
  const zoomHandler = useRef(onZoomStep)
  zoomHandler.current = onZoomStep
  const exportImage = useRef<(() => void) | undefined>(undefined)
  const latestRequest = useRef(exportRequest ?? 0)
  const exportedRequest = useRef(0)
  latestRequest.current = exportRequest ?? 0
  const exportPending = (): void => {
    if (latestRequest.current <= exportedRequest.current || !exportImage.current) return
    exportImage.current()
    exportedRequest.current = latestRequest.current
  }
  const specSignature = JSON.stringify(spec)
  useEffect(() => {
    const element = root.current
    if (!element) return
    let active = true
    let release: (() => void) | undefined
    void import('./chart-runtime.ts').then(({ mountChart }) => {
      if (active) {
        const mounted = mountChart(element, spec, (index) => { clickHandler.current?.(index) },
          (direction) => { zoomHandler.current?.(direction) })
        release = mounted.dispose
        exportImage.current = mounted.exportImage
        exportPending()
      }
    })
    return () => { active = false; exportImage.current = undefined; release?.() }
  }, [specSignature])
  useEffect(() => { exportPending() }, [exportRequest])
  return <div className={css.chart} ref={root} role="img" aria-label={spec.title} tabIndex={0} />
}, (previous, next) => previous.onDataClick === next.onDataClick
  && previous.onZoomStep === next.onZoomStep
  && previous.exportRequest === next.exportRequest
  && JSON.stringify(previous.spec) === JSON.stringify(next.spec))
