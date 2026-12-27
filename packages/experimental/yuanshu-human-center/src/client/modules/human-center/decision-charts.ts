/** 人力管理柱状图投影；仅使用已核实数值，缺失项不绘制为零，不依赖网络或 React。 */
import type { ChartSpec } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HumanDecisionBoard } from './decision-model.ts'

/** 图表分组与空态，按单位分开呈现以免工时、比例和金额混用。 */
export interface HumanDecisionChart {
  readonly title: string
  readonly spec: Extract<ChartSpec, { kind: 'bar' }> | undefined
}
function bars(title: string, unit: string, rows: readonly ArchiveRow[], label: string,
  columns: readonly { readonly key: string; readonly name: string }[]): HumanDecisionChart {
  const valid = rows.flatMap((row) => {
    const text = row.cells[label]
    return typeof text === 'string' && columns.every(column => typeof row.cells[column.key] === 'number')
      ? [{ label: text, values: columns.map(column => Number(row.cells[column.key])) }] : []
  })
    .sort((left, right) => right.values.reduce((sum, value) => sum + value, 0)
      - left.values.reduce((sum, value) => sum + value, 0))
  const chartRows = valid.slice(0, 30)
  const displayTitle = valid.length > 30 ? `${title}（前 30 项，共 ${valid.length} 项）` : title
  return { title: displayTitle, spec: chartRows.length ? { kind: 'bar', title: displayTitle, unit, stacked: false, compact: true,
    data: { labels: chartRows.map(row => row.label.slice(0, 80)),
      series: columns.map((column, index) => ({ name: column.name,
        values: chartRows.map(row => row.values[index] ?? 0) })) } } : undefined }
}
/** 人员与项目分别比较，柱状图不暗示不存在的时间趋势。 */
export function humanDecisionCharts(board: HumanDecisionBoard): readonly (readonly HumanDecisionChart[])[] {
  return [
    [bars('人员项目工时', '小时', board.assignments, 'name', [{ key: 'hours', name: '已批准' }, { key: 'pending', name: '已提交待审' }]),
      bars('当前项目分配比例', '%', board.assignments, 'name', [{ key: 'load', name: '分配比例' }])],
    [bars('项目已批准工时', '小时', board.projects, 'name', [{ key: 'hours', name: '已批准工时' }]),
      bars('项目工时计价成本', '元', board.projects, 'name', [{ key: 'cost', name: '计价成本' }])],
  ]
}
