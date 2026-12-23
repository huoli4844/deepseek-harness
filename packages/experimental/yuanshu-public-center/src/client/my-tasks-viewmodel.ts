/**
 * 岗位工作台事项视图模型：把投影响应转换为可筛选、可选中、带字段占位的展示模型。
 *
 * 纯函数，不依赖 React、网络或展示组件；缺失字段统一用占位符表示，不补造值或零。
 */
import type { WorkbenchHomeSnapshot, WorkbenchItem, WorkbenchItemKind, WorkbenchKindFilter } from './my-tasks-model.ts'

/** 字段缺失时的统一占位符。 */
const PLACEHOLDER = '— — —'

/** 详情字段。 */
export interface WorkbenchFieldView {
  readonly label: string
  readonly value: string
}

/** 单条工作台事项展示模型。 */
export interface WorkbenchItemView {
  readonly key: string
  readonly kind: WorkbenchItemKind
  readonly kindLabel: string
  readonly title: string
  readonly statusText: string
  readonly meta: readonly string[]
  readonly fields: readonly WorkbenchFieldView[]
}

/** 类别筛选项及当前投影中的真实条数。 */
export interface WorkbenchKindOption {
  readonly id: WorkbenchKindFilter
  readonly label: string
  readonly count: number
}

/** 工作台事项视图模型。 */
export interface WorkbenchItemsViewModel {
  readonly workbenchName: string
  readonly sourceText: string
  readonly kind: WorkbenchKindFilter
  readonly query: string
  readonly filters: readonly WorkbenchKindOption[]
  readonly items: readonly WorkbenchItemView[]
  readonly selected: WorkbenchItemView | undefined
  readonly emptyText: string | undefined
  readonly totalCount: number
}

/** 工作台事项视图状态：容器加载状态与展示模型合并后的结果。 */
export type WorkbenchItemsViewState =
  | { readonly state: 'loading' }
  | { readonly state: 'login-required' }
  | { readonly state: 'denied' }
  | { readonly state: 'failure' }
  | { readonly state: 'ready'; readonly model: WorkbenchItemsViewModel }

/** 视图模型构造选项。 */
export interface BuildWorkbenchItemsOptions {
  readonly kind?: WorkbenchKindFilter | undefined
  readonly query?: string | undefined
  readonly selectedKey?: string | undefined
}

/** 事项类别中文名。 */
function kindLabel(kind: WorkbenchItemKind): string {
  return kind === 'risk' ? '风险' : '任务'
}

/** 事项稳定键：不同类别之间的行 id 不保证唯一，必须带类别前缀。 */
function itemKey(item: WorkbenchItem): string {
  return `${item.kind}:${item.id}`
}

/** 把可选字段转成详情行；缺失值显示统一占位符。 */
function textOrPlaceholder(value: string | undefined): string {
  return value === undefined ? PLACEHOLDER : value
}

/** 搜索文本：覆盖标题、编号、项目、负责人与状态。 */
function searchableText(item: WorkbenchItem): string {
  return [item.title, item.code, item.project, item.owner, item.status]
    .filter((value): value is string => value !== undefined)
    .join('\n')
    .toLowerCase()
}

/** 构造单条事项展示模型。 */
function itemView(item: WorkbenchItem): WorkbenchItemView {
  const label = kindLabel(item.kind)
  const meta: string[] = []
  if (item.code !== undefined) meta.push(item.code)
  if (item.project !== undefined) meta.push(item.project)
  if (item.owner !== undefined) meta.push(item.owner)
  if (item.deadline !== undefined) meta.push(`截止：${item.deadline}`)
  return {
    key: itemKey(item),
    kind: item.kind,
    kindLabel: label,
    title: item.title,
    statusText: textOrPlaceholder(item.status),
    meta,
    fields: [
      { label: '类别', value: label },
      { label: '编号', value: textOrPlaceholder(item.code) },
      { label: '项目', value: textOrPlaceholder(item.project) },
      { label: '负责人', value: textOrPlaceholder(item.owner) },
      { label: '截止时间', value: textOrPlaceholder(item.deadline) },
      { label: '状态', value: textOrPlaceholder(item.status) },
    ],
  }
}

/** 判断事项是否匹配类别与关键词筛选。 */
function matches(item: WorkbenchItem, kind: WorkbenchKindFilter, needle: string): boolean {
  if (kind !== 'all' && item.kind !== kind) return false
  if (needle === '') return true
  return searchableText(item).includes(needle)
}

/**
 * 构造岗位工作台事项视图模型。
 * @param snapshot - 数据层加载得到的岗位工作台投影。
 * @param options - 当前类别筛选、关键词与选中项键。
 * @returns 筛选后的列表、选中详情与真实空态说明。
 */
export function buildWorkbenchItemsViewModel(
  snapshot: WorkbenchHomeSnapshot,
  options: BuildWorkbenchItemsOptions = {},
): WorkbenchItemsViewModel {
  const kind = options.kind ?? 'all'
  const query = options.query ?? ''
  const needle = query.trim().toLowerCase()
  const visible = snapshot.items.filter(item => matches(item, kind, needle)).map(itemView)
  const selected = visible.find(item => item.key === options.selectedKey) ?? visible[0]
  const totalCount = snapshot.items.length
  const riskCount = snapshot.items.filter(item => item.kind === 'risk').length
  const taskCount = snapshot.items.filter(item => item.kind === 'task').length
  const emptyText = totalCount === 0
    ? '当前岗位工作台投影未返回风险或任务事项；此处只展示宿主投影实际返回的数据，不补造事项。'
    : visible.length === 0
      ? '当前筛选条件下没有符合条件的工作台事项，可调整类别或关键词。'
      : undefined
  return {
    workbenchName: snapshot.name,
    sourceText: '来源：岗位工作台投影 A',
    kind,
    query,
    filters: [
      { id: 'all', label: '全部', count: totalCount },
      { id: 'risk', label: '风险', count: riskCount },
      { id: 'task', label: '任务', count: taskCount },
    ],
    items: visible,
    selected,
    emptyText,
    totalCount,
  }
}
