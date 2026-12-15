/** A2UI v1.0 的固定图表目录及独立界面入口。 */
import { useEffect, useMemo } from 'react'
import { A2uiSurface, createComponentImplementation } from '@a2ui/react'
import { Catalog, MessageProcessor } from '@a2ui/web_core'
import { chartSpecSchema, parseChartSpec, type ChartSpec } from './model.ts'
import { ChartView } from './ChartView.tsx'

const implementation = createComponentImplementation({ name: 'BusinessChart',
  schema: chartSpecSchema, allowedParents: ['Surface'] }, ({ props }) => <ChartView spec={parseChartSpec(props)} />)

/** 工作台可用的十二类图表目录。 */
export const businessChartCatalog = new Catalog('https://starpivot.cn/a2ui/business-charts/v1', '1.0', [implementation], [])

/** 仅从已授权业务数据创建图表；不接受外部 A2UI 消息直接写入。 */
export function BusinessA2uiChart({ spec }: { readonly spec: Exclude<ChartSpec, { kind: 'ontology-graph' }> }) {
  const validated = parseChartSpec(spec)
  const { processor, surface } = useMemo(() => {
    const processor = new MessageProcessor([businessChartCatalog])
    processor.processMessages([{ version: '1.0', createSurface: { surfaceId: 'business-chart',
      catalogId: businessChartCatalog.id, components: [{ id: 'root', component: 'BusinessChart', ...validated }] } }])
    return { processor, surface: processor.getSurface('business-chart') }
  }, [spec])
  useEffect(() => () => { processor.dispose() }, [processor])
  return surface ? <A2uiSurface surface={surface} /> : null
}
