/** 按图谱卡片的实际绘制范围判断点击；不依赖业务数据或网络。 */
import type { ECharts } from 'echarts/core'

function call(value: unknown, name: string, args: readonly unknown[] = []): unknown {
  if (!value || typeof value !== 'object') return
  const method: unknown = Reflect.get(value, name)
  if (typeof method !== 'function') return
  const result: unknown = Reflect.apply(method, value, args)
  return result
}

function number(value: unknown, key: string): number | undefined {
  if (!value || typeof value !== 'object') return
  const result: unknown = Reflect.get(value, key)
  return typeof result === 'number' ? result : undefined
}

function point(value: unknown): readonly [number, number] | undefined {
  if (!Array.isArray(value) || typeof value[0] !== 'number' || typeof value[1] !== 'number') return
  return [value[0], value[1]]
}

function containsCard(node: unknown, x: number, y: number): boolean {
  const graphic = call(node, 'getGraphicEl')
  const path = call(graphic, 'childAt', [0])
  const rect = call(path, 'getBoundingRect')
  const left = number(rect, 'x'), top = number(rect, 'y')
  const width = number(rect, 'width'), height = number(rect, 'height')
  if (left === undefined || top === undefined || width === undefined || height === undefined) return false
  const first = point(call(path, 'transformCoordToGlobal', [left, top]))
  const last = point(call(path, 'transformCoordToGlobal', [left + width, top + height]))
  if (!first || !last) return false
  return x >= Math.min(first[0], last[0]) && x <= Math.max(first[0], last[0])
    && y >= Math.min(first[1], last[1]) && y <= Math.max(first[1], last[1])
}

/** 返回鼠标所在的可见卡片序号；卡片外即使有标签或连线也不命中。 */
export function findFlowCard(instance: ECharts, x: number, y: number): number | undefined {
  // 图谱拖动与缩放会改变图形位置，读取当前图形变换才能与画面同步。
  const graph = call(call(call(instance, 'getModel'), 'getSeriesByIndex', [0]), 'getGraph')
  let found: number | undefined
  call(graph, 'eachNode', [(node: unknown) => {
    const index = number(node, 'dataIndex')
    if (index !== undefined && containsCard(node, x, y)) found = index
  }])
  return found
}
