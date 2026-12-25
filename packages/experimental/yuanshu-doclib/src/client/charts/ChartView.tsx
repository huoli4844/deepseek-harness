/** 图表容器只处理生命周期，重型图表引擎在首次显示时加载。 */
import { memo, useEffect, useRef } from 'react'
import type { ChartSpec } from './model.ts'
import { FlowMapView } from './FlowMapView.tsx'
import { OntologyGraph3DView } from './OntologyGraph3DView.tsx'
import css from './chart.module.css'

interface ChartViewProps {
  readonly spec: ChartSpec
  readonly onDataClick?: (index: number) => void
  readonly onZoomStep?: (direction: -1 | 1) => void
  readonly exportRequest?: number
  readonly hint?: string
  readonly hintTitle?: string
}

function RuntimeChartView({ spec, onDataClick, onZoomStep, exportRequest }: ChartViewProps) {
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
}

/** 受控图表展示组件；业务流程图谱可按规格选择 SVG 渲染，其余图表进入 ECharts 容器。 */
export const ChartView = memo(function ChartView(props: ChartViewProps) {
  if (props.spec.kind === 'business-flow' && props.spec.render !== 'canvas') {
    return <FlowMapView spec={props.spec} onDataClick={props.onDataClick}
      onZoomStep={props.onZoomStep} exportRequest={props.exportRequest} />
  }
  if (props.spec.kind === 'ontology-graph' && props.spec.mode === '3d') {
    return <OntologyGraph3DView spec={props.spec} onDataClick={props.onDataClick}
      onZoomStep={props.onZoomStep} hint={props.hint} hintTitle={props.hintTitle} />
  }
  return <RuntimeChartView {...props} />
}, (previous, next) => previous.onDataClick === next.onDataClick
  && previous.onZoomStep === next.onZoomStep
  && previous.exportRequest === next.exportRequest
  && previous.hint === next.hint
  && previous.hintTitle === next.hintTitle
  && JSON.stringify(previous.spec) === JSON.stringify(next.spec))
