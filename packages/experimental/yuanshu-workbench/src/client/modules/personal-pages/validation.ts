/** 个人页配置纯校验：归一化现有受控卡片，不读取本地或网络，不依赖 React。 */
import type { PersonalPage, PersonalWidget } from './model.ts'

/** data-query 卡的接口路径：只允许目录前缀的站内路径（可含 {name} 占位符），杜绝外链与注入。 */
const QUERY_PATH_PATTERN = /^\/api\/v1\/[A-Za-z0-9/._{}-]{1,180}$/u

/** data-query 卡的参数表：键为短字符串，值允许字符串、有限数字与布尔（读取时归一为字符串）。 */
function isQueryParams(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const entries = Object.entries(value)
  return entries.length <= 10 && entries.every(([name, raw]) =>
    /^[A-Za-z0-9_-]{1,40}$/u.test(name)
    && (typeof raw === 'string' && raw.length <= 200
      || typeof raw === 'number' && Number.isFinite(raw)
      || typeof raw === 'boolean'))
}

/** 把参数值统一转成字符串，保证落盘与查询参数类型一致。 */
function normalizeQueryParams(params: unknown): Record<string, string> {
  return Object.fromEntries(Object.entries(params as Record<string, unknown>)
    .map(([name, raw]) => [name, String(raw)]))
}

/** data-query 卡的字段中文标签映射：字段名为短标识，标签为 1~20 字的展示文本。 */
function isQueryLabels(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const entries = Object.entries(value)
  return entries.length <= 20 && entries.every(([name, raw]) =>
    /^[A-Za-z0-9_-]{1,40}$/u.test(name) && typeof raw === 'string' && raw.trim().length > 0 && raw.length <= 20)
}

/** 卡片编码是否合法；type 联合扩展后无需改这里。 */
function isWidget(value: unknown): value is PersonalWidget {
  if (typeof value !== 'object' || value === null) return false
  const { id, type, period, memberId, path, params, title, columns, labels, view, aggregate } = Object.fromEntries(Object.entries(value))
  if (typeof id !== 'string' || id === '') return false
  if (type !== 'labor-month' && type !== 'member-labor' && type !== 'headcount' && type !== 'data-query') return false
  if (period !== undefined && period !== 'week' && period !== 'month') return false
  if (memberId !== undefined && typeof memberId !== 'number') return false
  if (title !== undefined && (typeof title !== 'string' || title.length > 40)) return false
  if (view !== undefined && view !== 'table' && view !== 'stats' && view !== 'bar') return false
  if (aggregate !== undefined && aggregate !== 'sum' && aggregate !== 'avg'
    && aggregate !== 'max' && aggregate !== 'min' && aggregate !== 'count') return false
  if (labels !== undefined && !isQueryLabels(labels)) return false
  if (columns !== undefined && (!Array.isArray(columns) || columns.length > 8
    || columns.some(item => typeof item !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/u.test(item)))) return false
  if (type === 'data-query') {
    if (typeof path !== 'string' || !QUERY_PATH_PATTERN.test(path)) return false
    if (params !== undefined && !isQueryParams(params)) return false
  } else if (path !== undefined || params !== undefined) {
    return false
  }
  return true
}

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
      if (!isWidget(widget)) return []
      const cleaned = widget.params === undefined ? widget : { ...widget, params: normalizeQueryParams(widget.params) }
      const labels = widget.labels === undefined
        ? cleaned
        : { ...cleaned, labels: Object.fromEntries(Object.entries(widget.labels).map(([name, raw]) => [name, raw.trim()])) }
      return [labels]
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

/** 页面数组归一化；无法识别的条目丢弃。 */
/** 校验并归一化云端或本地个人页，保留已有卡片白名单。 */
export function normalizePersonalPages(value: readonly unknown[]): readonly PersonalPage[] {
  return value.flatMap((item) => {
    const page = normalizePage(item)
    return page === undefined ? [] : [page]
  })
}
