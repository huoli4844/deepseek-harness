/** 数据卡纯计算：分类计数、数值统计及受控图表投影，不访问网络或持有 React 状态。 */
import type { PersonalWidget } from './model.ts'
import type { ChartSpec } from '../../charts/model.ts'
type Row = Readonly<Record<string, unknown>>
/** 表格仅呈现原始标量值，嵌套对象不强行转成展示文字。 */
export function widgetCell(value: unknown): string | number | undefined {
  if (typeof value === 'string' || typeof value === 'number' && Number.isFinite(value)) return value
  return typeof value === 'boolean' ? String(value) : undefined
}
/** 统计字段从完整集合推导，空值不参与数值求和，编号不作为隐式度量。 */
export function widgetNumbers(rows: readonly Row[]): readonly string[] {
  return [...new Set(rows.flatMap(row => Object.keys(row)))].filter(key => key !== 'id' && rows.some(row => typeof row[key] === 'number'))
}
/** 分类图按真实字段值计数；缺省兼容单文本列，显式度量保留逐行数值对比。 */
export function widgetBar(widget: PersonalWidget, rows: readonly Row[], label: (key: string) => string): ChartSpec | undefined {
  const numeric = widgetNumbers(rows)
  const selected = widget.columns ?? numeric
  const measure = selected.find(key => numeric.includes(key))
  const group = widget.groupBy ?? (widget.columns?.length === 1 && measure === undefined ? widget.columns[0] : undefined)
  let names: string[], values: number[]
  let unit: string
  if (group) {
    if (!rows.some(row => Object.hasOwn(row, group))) throw new Error('分组字段未包含在返回记录中')
    const counts = new Map<string, number>()
    for (const row of rows) {
      const raw = row[group]
      if (raw !== null && raw !== undefined && typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') {
        throw new Error('分组字段必须是文本、数字或状态值')
      }
      const name = raw === null || raw === undefined || raw === '' ? '未填写' : String(raw)
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const sorted = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    names = sorted.map(([name]) => name); values = sorted.map(([, value]) => value); unit = '数量'
  } else {
    if (!measure) throw new Error('条形图缺少数值字段，请选择度量列或指定分类分组字段')
    const textKeys = [...new Set(rows.flatMap(row => Object.keys(row)))].filter(key => rows.some(row => typeof row[key] === 'string'))
    const nameKey = widget.columns?.find(key => key !== measure && textKeys.includes(key))
      ?? ['name', 'code', 'title', 'label'].find(key => textKeys.includes(key)) ?? textKeys[0]
    const points = rows.flatMap((row, index) => typeof row[measure] === 'number' && Number.isFinite(row[measure])
      ? [{ name: String(widgetCell(row[nameKey ?? '']) ?? index + 1), value: row[measure] }] : []).sort((a, b) => b.value - a.value)
    names = points.map(point => point.name); values = points.map(point => point.value); unit = label(measure)
  }
  if (!names.length) return
  if (names.length > 120) throw new Error('图表分类超过展示上限，请缩小筛选范围')
  return { kind: 'bar', title: widget.title || (group ? label(group) : unit), stacked: false,
    data: { labels: names, series: [{ name: unit, values }] } }
}
/** 全量数值聚合；没有实际数值时不返回伪造零值。 */
export function widgetStats(widget: PersonalWidget, rows: readonly Row[], total: number) {
  if (widget.aggregate === 'count') return [{ key: 'total', value: total }]
  return (widget.columns ?? widgetNumbers(rows)).flatMap((key) => {
    const values = rows.flatMap(row => typeof row[key] === 'number' && Number.isFinite(row[key]) ? [row[key]] : [])
    if (!values.length) return []
    const sum = values.reduce((a, b) => a + b, 0)
    const value = widget.aggregate === 'avg' ? sum / values.length : widget.aggregate === 'min' ? Math.min(...values)
      : widget.aggregate === 'max' ? Math.max(...values) : sum
    return [{ key, value }]
  }).slice(0, 6)
}
