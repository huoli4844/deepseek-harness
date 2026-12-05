/** 个人页配置纯校验：归一化现有受控卡片，不读取本地或网络，不依赖 React。 */
import type { PersonalPage } from './model.ts'
import { normalizePersonalWidget } from '../../../business-forms/personal-page-widget.ts'

/** 旧版单类型页面（kind 结构）归一化为单卡片页面；无法识别时丢弃。 */
function normalizePage(value: unknown): PersonalPage | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const entry = Object.fromEntries(Object.entries(value))
  const { id, name, hidden } = entry
  if (typeof id !== 'string' || id === '' || typeof name !== 'string'
    || name.trim().length === 0 || name.length > 40) return undefined
  if (Array.isArray(entry.widgets)) {
    // 读取校验通过后归一参数与标签（数字转字符串、标签去空白），保证卡片结构落盘后可原样读回。
    const widgets = entry.widgets.flatMap((widget) => {
      const normalized = normalizePersonalWidget(widget)
      return normalized ? [normalized] : []
    })
    return widgets.length > 0 ? { id, name, hidden: hidden === true, widgets } : undefined
  }
  const kind = entry.kind as unknown
  const period = entry.period as unknown
  if (kind !== 'project-labor' && kind !== 'headcount') return undefined
  const legacyPeriod = period === 'week' || period === 'month' ? period : undefined
  return {
    id, name, hidden: hidden === true,
    widgets: [{ id: `${id}-main`, type: kind === 'headcount' ? 'headcount' : 'labor-month',
      ...(legacyPeriod === undefined ? {} : { period: legacyPeriod }) }],
  }
}

/** 校验并归一化云端或本地个人页，保留已有卡片白名单。 */
export function normalizePersonalPages(value: readonly unknown[]): readonly PersonalPage[] {
  return value.flatMap((item) => {
    const page = normalizePage(item)
    return page === undefined ? [] : [page]
  })
}
