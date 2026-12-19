/**
 * 决策队列视图模型：把宿主优先级投影转换为可筛选、可选中查看详情的展示模型。
 *
 * 纯函数，不依赖 React 或网络；宿主未返回的严重度、截止时间等字段不推断、不展示。
 */
import type { LoadResult, RawHomeRows } from '../model.ts'
import type { DecisionsModel, DecisionItemModel } from '../view-model.ts'
import { SOURCES, fieldOf, sectionOf } from './metrics.ts'

/** 决策投影缺失字段的说明。 */
const DETAIL_NOTE = '宿主决策投影仅返回标题与摘要；严重度、截止时间、业务域、推荐动作与来源工作台字段未由宿主投影，页面不展示推断值，跳转与动作执行待后台字段确认后接入（B 类）。'

/** 把行投影转换为决策条目。 */
function toDecisionItem(rows: readonly { readonly title: string; readonly detail: string }[]): readonly DecisionItemModel[] {
  return rows.map((row, index) => {
    const id = `decision-${index}`
    const detail = row.detail.trim()
    return {
      id,
      title: row.title,
      detail: detail === '' ? '— — —' : detail,
      detailField: fieldOf(detail === '' ? undefined : detail, SOURCES.decisions),
      source: SOURCES.decisions,
    }
  })
}

/**
 * 构造决策队列展示模型。
 * @param result - 优先级投影读取结果。
 * @param query - 当前筛选关键词。
 * @param selectedId - 当前选中条目标识。
 * @returns 决策队列展示模型。
 */
export function buildDecisionsModel(
  result: LoadResult<RawHomeRows>,
  query: string,
  selectedId: string | undefined,
): DecisionsModel {
  const state = sectionOf(result)
  const items = result.state === 'ready' ? toDecisionItem(result.data.rows) : []
  const keyword = query.trim().toLowerCase()
  const filteredItems = keyword === ''
    ? items
    : items.filter(item => item.title.toLowerCase().includes(keyword) || item.detail.toLowerCase().includes(keyword))
  const selected = filteredItems.find(item => item.id === selectedId) ?? filteredItems[0]
  return {
    state,
    query,
    total: items.length,
    filtered: filteredItems.length,
    items: filteredItems,
    selected,
    placeholder: fieldOf(undefined, SOURCES.decisions),
    filterEmptyNote: '没有匹配当前筛选的决策事项。',
    detailNote: DETAIL_NOTE,
  }
}
