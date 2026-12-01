/**
 * 岗位工作台投影视图模型：只转换已读取的业务记录，不生成演示值。
 * 本模块不请求接口，也不依赖 React；缺少的业务维度留空。
 */
import type {
  DecisionCenterModel, Field, OperatorLocaleKey, OperatorPeriod, OperatorViewModel,
  ProjectCardModel, ProjectScreenModel, QueueItemModel,
} from './model.ts'
import type { RawItem, RawProjections, RawRow } from './source.ts'

/** 有接口值才展示；空值保留待抓样状态。 */
function live(value: string | undefined, source: string): Field<string> {
  return { value: value?.trim() || undefined, tier: 'ready', source }
}

/** 以稳定来源标识映射真实风险事项。 */
function riskItem(item: RawItem): QueueItemModel {
  return {
    id: `risk-${item.id}`,
    kind: 'risk',
    categoryKey: 'operator.filter.risk',
    title: live(item.title, 'workbench_home'),
    meta: live([item.project, item.owner, item.deadline].filter(Boolean).join(' · '), 'workbench_home'),
    severity: 'none',
    source: 'workbench_home',
  }
}

/** 简报中的汇总行只展示后台给出的标题与明细，不推断单件事件。 */
function anomalyItem(row: RawRow, index: number): QueueItemModel {
  return {
    id: `anomaly-${index}`,
    kind: 'anomaly',
    categoryKey: 'operator.filter.anomaly',
    title: live(row.title, 'workbench_briefing'),
    meta: live(row.detail, 'workbench_briefing'),
    severity: 'none',
    source: 'workbench_briefing',
  }
}

/** 决策队列直接使用投影返回的记录。 */
function decisionItem(row: RawRow, index: number): QueueItemModel {
  return {
    id: `decision-${index}`,
    kind: 'decision',
    categoryKey: 'operator.filter.decision',
    title: live(row.title, 'workbench_decisions'),
    meta: live(row.detail, 'workbench_decisions'),
    severity: 'none',
    source: 'workbench_decisions',
  }
}

function decisionCenter(queue: readonly QueueItemModel[], raw: RawProjections): DecisionCenterModel {
  const count = (kind?: QueueItemModel['kind']): Field<string> => ({
    value: (kind === 'risk' ? raw.risks !== undefined
      : kind === 'anomaly' ? raw.briefing !== undefined
        : kind === 'decision' ? raw.decisions !== undefined
          : raw.risks !== undefined && raw.briefing !== undefined && raw.decisions !== undefined)
      ? String(kind === undefined ? queue.length : queue.filter(item => item.kind === kind).length)
      : undefined,
    tier: 'ready',
    source: 'workbench_home',
  })
  return {
    filters: [
      { id: 'all', nameKey: 'operator.filter.all', count: count() },
      { id: 'risk', nameKey: 'operator.filter.risk', count: count('risk') },
      { id: 'anomaly', nameKey: 'operator.filter.anomaly', count: count('anomaly') },
      { id: 'decision', nameKey: 'operator.filter.decision', count: count('decision') },
    ],
    queue,
    selected: queue[0],
    detail: undefined,
  }
}

function projectCard(row: RawRow, index: number): ProjectCardModel {
  return {
    id: `project-${index}`,
    name: live(row.title, 'workbench_home'),
    stage: live(undefined, 'workbench_home'),
    progress: live(undefined, 'workbench_home'),
    risk: live(undefined, 'workbench_home'),
  }
}

function projectDetail(card: ProjectCardModel | undefined): ProjectScreenModel['detail'] {
  return card === undefined ? undefined : { projectId: card.id, projectName: card.name, panels: [] }
}

/** 只按真实投影组装岗位工作台；无来源的指标和专题保持空状态。 */
export function buildOperatorViewModel(raw: RawProjections, _period: OperatorPeriod = 'month'): OperatorViewModel {
  const queue = [
    ...(raw.risks ?? []).map(riskItem),
    ...(raw.briefing ?? []).filter(row => row.title.trim() !== '').map(anomalyItem),
    ...(raw.decisions ?? []).filter(row => row.title.trim() !== '').map(decisionItem),
  ]
  const cards = (raw.projects ?? []).filter(row => row.title.trim() !== '').slice(0, 12).map(projectCard)
  return {
    overview: { kpis: [], laborHours: { projectRows: [] } },
    decisions: decisionCenter(queue, raw),
    projects: { cards, detail: projectDetail(cards[0]) },
    functional: { departments: [] },
    evidence: { chain: [] },
  }
}

/** 选择队列中真实存在的事项；详情等待正式业务来源。 */
export function selectDecisionItem(model: DecisionCenterModel, id: string | undefined): DecisionCenterModel {
  if (id === undefined) return model
  const selected = model.queue.find(item => item.id === id) ?? model.queue[0]
  return { ...model, selected, detail: undefined }
}

/** 选择真实项目，未接入的穿透面板不生成内容。 */
export function selectProjectCard(model: ProjectScreenModel, id: string | undefined): ProjectScreenModel {
  if (id === undefined) return model
  const card = model.cards.find(item => item.id === id)
  return card === undefined ? model : { ...model, detail: projectDetail(card) }
}

/** 按风险、异常、决策类别筛选当前投影队列。 */
export function filterDecisionQueue(model: DecisionCenterModel, filterId: string): DecisionCenterModel {
  const queue = filterId === 'all' ? model.queue : model.queue.filter(item => item.kind === filterId)
  return { ...model, queue, selected: queue[0], detail: undefined }
}

/** 当前项目穿透面板未接入业务字段，暂无指标标签。 */
export function metricKeysForPanel(_panelId: string): readonly OperatorLocaleKey[] {
  return []
}
