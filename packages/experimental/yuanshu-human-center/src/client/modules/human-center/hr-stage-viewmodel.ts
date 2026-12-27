/** 员工全生命周期阶段总览投影：把生命周期概览与最近事件转成阶段列、员工时间线和助手上下文。 */
import type { HumanRecordCount } from './records-source.ts'
import type { HrObjectDetail, HrStageBoard, HrStageColumn, HrStageFocus, HrStageKey, HrStagePerson, HrTimelineStep } from './hr-stage-model.ts'
import type { HumanBoard } from './model.ts'
import type { HrTabId } from './hr-resource-model.ts'

interface StageMeta {
  readonly key: HrStageKey
  readonly label: string
  readonly description: string
  readonly statuses: readonly string[]
  readonly countLabel: string
  readonly resource: string
  readonly resourceLabel: string
  readonly tab: HrTabId
}

const STAGE_META: readonly StageMeta[] = [
  { key: 'onboarding', label: '待入职', description: '入职准备与办理', statuses: ['候选人', '已录用', '待入职'],
    countLabel: '待入职', resource: 'onboarding-tasks', resourceLabel: '入职任务', tab: 'employee' },
  { key: 'probation', label: '试用期', description: '试用期评估与转正节点', statuses: ['试用期'],
    countLabel: '试用期', resource: 'probation-reviews', resourceLabel: '试用评估', tab: 'employee' },
  { key: 'regular', label: '在职合同', description: '劳动合同与续签管理', statuses: ['正式在职'],
    countLabel: '正式在职', resource: 'contracts', resourceLabel: '劳动合同', tab: 'employee' },
  { key: 'changing', label: '变动中', description: '异动审批与生效', statuses: ['变动中'],
    countLabel: '变动中', resource: 'employee-changes', resourceLabel: '员工变动', tab: 'employee' },
  { key: 'exit', label: '离职办理中', description: '离职交接与离职后事项', statuses: ['离职办理中', '已离职', '已关闭'],
    countLabel: '离职办理中', resource: 'offboardings', resourceLabel: '离职单', tab: 'exit' },
]

const STAGE_ORDER: readonly HrStageKey[] = ['onboarding', 'probation', 'regular', 'changing', 'exit']
const STAGE_INDEX: Readonly<Record<HrStageKey, number>> = { onboarding: 0, probation: 1, regular: 2, changing: 3, exit: 4 }
const TIMELINE_LABELS = ['入职', '试用期', '在职合同', '异动', '离职'] as const

const NEXT_STEPS: Readonly<Record<HrStageKey, string>> = {
  onboarding: '核对入职材料、背景调查/体检与入职任务完成情况，确认入职日期前全部准备就绪。',
  probation: '核对试用期目标与主管评价，联系评估责任人补齐评估结论，明确转正、延期或调整安排。',
  regular: '核对合同到期日与续签意向，提前安排续签沟通并确认关键岗位安排。',
  changing: '核对异动审批、生效日期及对合同与薪酬信息的影响。',
  exit: '跟进离职交接任务、权限与设备回收，并记录离职后事项。',
}

const PROMPTS: Readonly<Record<HrStageKey, readonly string[]>> = {
  onboarding: ['这位候选人入职准备到哪一步了？', '生成入职准备核对摘要', '还差哪些入职材料？'],
  probation: ['这名员工试用期到哪一步了？', '生成试用期评估跟进摘要', '起草给直属主管的提醒'],
  regular: ['这份合同什么时候到期？', '生成合同续签沟通摘要'],
  changing: ['这次异动影响到哪些合同或薪酬信息？', '生成异动核对摘要'],
  exit: ['这名员工离职交接还差什么？', '生成离职交接清单'],
}

const FOCUS_DEFS: readonly {
  readonly key: string
  readonly cardLabel: string
  readonly label: string
  readonly unit: string
  readonly note: string
  readonly stage: HrStageKey
}[] = [
  { key: 'probation-overdue', cardLabel: '试用期评估逾期', label: '试用期评估逾期', unit: '人', note: '点击筛选试用期人员', stage: 'probation' },
  { key: 'contract-due', cardLabel: '合同 60 天内到期', label: '合同 60 天内到期', unit: '份', note: '含 7 天内到期需优先跟进', stage: 'regular' },
  { key: 'probation-due', cardLabel: '本月待转正', label: '本月待转正', unit: '人', note: '需核对试用目标', stage: 'probation' },
  { key: 'exit-resigning', cardLabel: '离职办理中', label: '离职办理中', unit: '人', note: '交接与权限回收跟进', stage: 'exit' },
]

function cardValue(board: HumanBoard, label: string): string | undefined {
  return board.cards.find(card => card.label === label)?.value
}

function cardNumber(board: HumanBoard, label: string): number | undefined {
  const raw = cardValue(board, label)
  if (raw === undefined) return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

function resourceCount(counts: readonly HumanRecordCount[] | undefined, resource: string): number | undefined {
  const row = counts?.find(item => item.resource === resource)
  return row?.state === 'ready' ? row.total : undefined
}

function stageMeta(key: HrStageKey): StageMeta {
  return STAGE_META.find(item => item.key === key) ?? STAGE_META[0] as StageMeta
}

function focusSummary(board: HumanBoard, values: readonly string[]): string {
  const parts = values.flatMap((label) => {
    const value = cardValue(board, label)
    const unit = label === '合同 60 天内到期' ? '份' : '人'
    return value === undefined ? [] : [`${label} ${value} ${unit}`]
  })
  return parts.join(' · ')
}

function stageHighlight(board: HumanBoard, key: HrStageKey, counts: readonly HumanRecordCount[] | undefined): string {
  if (key === 'onboarding') {
    const total = resourceCount(counts, 'onboarding-tasks')
    return total === undefined ? stageMeta(key).description : `入职任务 ${total} 条`
  }
  if (key === 'probation') return focusSummary(board, ['试用期评估逾期', '本月待转正']) || stageMeta(key).description
  if (key === 'regular') return focusSummary(board, ['合同 60 天内到期']) || stageMeta(key).description
  if (key === 'changing') return focusSummary(board, ['本月异动']) || stageMeta(key).description
  return focusSummary(board, ['本月离职']) || stageMeta(key).description
}

function timelineFor(stageKey: HrStageKey, status: string, date: string | undefined, highlight: string): readonly HrTimelineStep[] {
  const index = STAGE_INDEX[stageKey]
  const completed = stageKey === 'exit' && (status === '已离职' || status === '已关闭')
  return TIMELINE_LABELS.map((label, stepIndex) => {
    const state = stepIndex < index ? 'done' : stepIndex === index ? (completed ? 'done' : 'current') : 'todo'
    const description = stepIndex < index ? '已进入后续阶段'
      : stepIndex === index ? (completed ? `${status}${date === undefined ? '' : ` · ${date}`}` : `${status}${date === undefined ? '' : ` · ${date}`} · ${highlight}`)
        : '待后续推进'
    return { label, state, description, ...(stepIndex === index && date !== undefined ? { date } : {}) }
  })
}

function stageAction(stage: StageMeta) {
  return { label: `查看${stage.resourceLabel}`, tab: stage.tab, resource: stage.resource }
}

function personDetail(board: HumanBoard, person: { readonly id: string }, stage: StageMeta, highlight: string): HrObjectDetail {
  const event = board.events?.find(item => `event:${stage.key}:${item.id}` === person.id)
  const status = event?.status ?? stage.label
  const date = event?.date
  return {
    title: event?.employee ?? `员工 ${stage.label}`,
    status: stage.statuses.includes(status) ? status : stage.label,
    statusTone: stage.key === 'exit' ? 'warn' : 'accent',
    meta: `${stage.label} · ${stage.description} · 最近事件 ${date ?? '日期待核实'}`,
    facts: [
      { label: '当前阶段', value: stage.label },
      { label: '最近事件', value: `${status}${date === undefined ? '' : ` · ${date}`}` },
      { label: '阶段关注', value: highlight },
    ],
    timeline: timelineFor(stage.key, status, date, highlight),
    evidence: [
      { key: 'event', title: '最近生命周期事件', meta: `${status} · ${date ?? '日期待核实'}`,
        description: '来自员工生命周期概览的最近变更记录，用于定位当前生命周期阶段。' },
      { key: 'focus', title: '阶段关注', meta: highlight,
        description: '来自生命周期概览指标的阶段汇总，可能包含其他员工，仅作阶段跟进参考。' },
      { key: 'entry', title: `${stage.resourceLabel}入口`, meta: `${stage.tab} 页签`,
        description: `当前概览未直接返回该员工的单据明细；可在“${stage.label}”对应台账查看${stage.resourceLabel}。` },
    ],
    nextStep: NEXT_STEPS[stage.key],
    assistantContext: `当前对象：${event?.employee ?? stage.label}（${status}，阶段：${stage.label}）；最近事件 ${date ?? '日期待核实'}；阶段关注：${highlight}。`,
    assistantPrompts: PROMPTS[stage.key],
    actions: stage.tab === 'employee'
      ? [stageAction(stage)]
      : [stageAction(stage), { label: '查看劳动合同', tab: 'employee', resource: 'contracts' }],
  }
}

function stageDetail(stage: StageMeta, count: string | undefined, highlight: string): HrObjectDetail {
  return {
    title: `${stage.label}阶段`,
    status: count === undefined ? '— — —' : `${count} 人`,
    statusTone: stage.key === 'exit' ? 'warn' : 'accent',
    meta: stage.description,
    facts: [
      { label: '阶段人数', value: count ?? '— — —' },
      { label: '阶段关注', value: highlight },
      { label: '关联资源', value: stage.resourceLabel },
    ],
    timeline: timelineFor(stage.key, stage.label, undefined, highlight),
    evidence: [
      { key: 'focus', title: '阶段关注', meta: highlight,
        description: '来自生命周期概览指标的阶段汇总；具体员工可切换到对应资源台账核对。' },
    ],
    nextStep: NEXT_STEPS[stage.key],
    assistantContext: `当前对象：${stage.label}阶段（${stage.description}）；阶段人数 ${count ?? '待核实'}；阶段关注：${highlight}。`,
    assistantPrompts: ['这个阶段目前有哪些关注事项？', '生成本阶段跟进摘要'],
    actions: [stageAction(stage)],
  }
}

/** 从生命周期概览生成聚焦筛选、阶段列与可选中的人员对象。 */
export function hrStageBoard(board: HumanBoard, counts?: readonly HumanRecordCount[]): HrStageBoard {
  const focuses: readonly HrStageFocus[] = FOCUS_DEFS.map((definition) => {
    const raw = cardValue(board, definition.cardLabel)
    const numeric = cardNumber(board, definition.cardLabel)
    return {
      key: definition.key, label: definition.label,
      value: raw === undefined ? '— — —' : `${raw} ${definition.unit}`,
      note: definition.note, tone: numeric !== undefined && numeric > 0 ? 'warn' : 'neutral',
      stage: definition.stage,
    }
  })
  const stages: readonly HrStageColumn[] = STAGE_META.map((stage) => {
    const count = cardValue(board, stage.countLabel)
    const highlight = stageHighlight(board, stage.key, counts)
    const people: readonly HrStagePerson[] = (board.events ?? [])
      .filter(event => stage.statuses.includes(event.status))
      .map((event) => {
        const id = `event:${stage.key}:${event.id}`
        const person = { id }
        const detail = personDetail(board, person, stage, highlight)
        return {
          id, title: event.employee, subtitle: `${event.status} · ${event.date}`,
          meta: `最近变更记录 · ${stage.label}`, status: event.status,
          statusTone: stage.key === 'exit' ? 'warn' : 'accent',
          tags: [{ label: event.status, tone: stage.key === 'exit' ? 'warn' : 'accent' }],
          detail,
        }
      })
    return {
      key: stage.key, label: stage.label, description: stage.description, count, highlight,
      resource: stage.resource, tab: stage.tab, people, detail: stageDetail(stage, count, highlight),
    }
  })
  const order = new Map(STAGE_ORDER.map((key, index) => [key, index]))
  return { focuses, stages: [...stages].sort((left, right) => (order.get(left.key) ?? 0) - (order.get(right.key) ?? 0)) }
}

/** 合并当前员工或阶段上下文与问题，供人力助手会话使用。 */
export function hrAssistantPrompt(detail: HrObjectDetail, question: string): string {
  return `请基于以下人力工作台对象回答问题或生成跟进摘要。\n${detail.assistantContext}\n\n问题：${question}`
}
