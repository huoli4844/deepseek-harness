/** 员工全生命周期阶段总览投影：把生命周期概览与最近事件转成阶段列、员工时间线和助手上下文。 */
import { referenceLabel, rowId, scalarText } from './hr-derived-utils.ts'
import type { HumanRecordCount } from './records-source.ts'
import type { HrObjectDetail, HrStageBoard, HrStageColumn, HrStageFocus, HrStageFocusTarget, HrStageKey, HrStagePerson, HrTimelineStep } from './hr-stage-model.ts'
import type { HrRecordRow, HrTabId } from './hr-resource-model.ts'
import type { HumanBoard } from './model.ts'

interface StageMeta {
  readonly key: HrStageKey
  readonly label: string
  readonly description: string
  readonly statuses: readonly string[]
  /** 员工主档 lifecycle_status 中对应本阶段的原值。 */
  readonly rosterStatus: string
  readonly countLabel: string
  readonly resource: string
  readonly resourceLabel: string
  readonly tab: HrTabId
}

const STAGE_META: readonly StageMeta[] = [
  { key: 'onboarding', label: '待入职', description: '入职准备与办理', statuses: ['待入职'], rosterStatus: 'PENDING_ONBOARD',
    countLabel: '待入职', resource: 'onboarding-tasks', resourceLabel: '入职任务', tab: 'employee' },
  { key: 'probation', label: '试用期', description: '试用期评估与转正节点', statuses: ['试用期'], rosterStatus: 'PROBATION',
    countLabel: '试用期', resource: 'probation-reviews', resourceLabel: '试用评估', tab: 'employee' },
  { key: 'regular', label: '在职合同', description: '劳动合同与续签管理', statuses: ['正式在职'], rosterStatus: 'REGULAR',
    countLabel: '正式在职', resource: 'contracts', resourceLabel: '劳动合同', tab: 'employee' },
  { key: 'changing', label: '变动中', description: '异动审批与生效', statuses: ['变动中'], rosterStatus: 'CHANGING',
    countLabel: '变动中', resource: 'employee-changes', resourceLabel: '员工变动', tab: 'employee' },
  { key: 'exit', label: '离职办理中', description: '离职交接与离职后事项', statuses: ['离职办理中'], rosterStatus: 'RESIGNING',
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
  readonly target: HrStageFocusTarget
}[] = [
  { key: 'probation-overdue', cardLabel: '试用期评估逾期', label: '试用期评估逾期', unit: '人', note: '点击查看逾期试用评估', stage: 'probation',
    target: { tab: 'employee', view: 'view:probation-calendar', status: 'focus:probation-overdue' } },
  { key: 'contract-due', cardLabel: '合同 60 天内到期', label: '合同 60 天内到期', unit: '份', note: '点击查看到期合同', stage: 'regular',
    target: { tab: 'employee', view: 'view:contract-tracker', status: 'focus:contract-due' } },
  { key: 'probation-due', cardLabel: '本月待转正', label: '本月待转正', unit: '人', note: '点击查看试用期届满日历', stage: 'probation',
    target: { tab: 'employee', view: 'view:probation-calendar', status: 'focus:probation-due' } },
  { key: 'exit-resigning', cardLabel: '离职办理中', label: '离职办理中', unit: '人', note: '点击查看离职办理人员', stage: 'exit',
    target: { tab: 'exit', view: 'view:exit-employees', status: 'resigning' } },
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
    ...(event?.employeeKey === undefined ? {} : { employeeKey: event.employeeKey }),
  }
}

function memberText(row: HrRecordRow, ...names: readonly string[]): string | undefined {
  for (const name of names) {
    const value = scalarText(row[name]) ?? referenceLabel(row, name)
    if (value !== undefined && value !== '') return value
  }
  return undefined
}

function memberDetail(name: string, stage: StageMeta, highlight: string, employeeKey: string): HrObjectDetail {
  const status = stage.statuses[0] ?? stage.label
  return {
    title: name,
    status,
    statusTone: stage.key === 'exit' ? 'warn' : 'accent',
    meta: `${stage.label} · ${stage.description} · 员工主档当前状态`,
    facts: [
      { label: '当前阶段', value: stage.label },
      { label: '生命周期状态', value: status },
      { label: '阶段关注', value: highlight },
    ],
    timeline: timelineFor(stage.key, status, undefined, highlight),
    evidence: [
      { key: 'member', title: '员工主档', meta: `${status} · 成员主档`,
        description: '来自员工主档的当前生命周期状态，用于核对阶段名单。' },
      { key: 'focus', title: '阶段关注', meta: highlight,
        description: '来自生命周期概览指标的阶段汇总，可能包含其他员工，仅作阶段跟进参考。' },
    ],
    nextStep: NEXT_STEPS[stage.key],
    assistantContext: `当前对象：${name}（${status}，阶段：${stage.label}）；阶段关注：${highlight}。`,
    assistantPrompts: PROMPTS[stage.key],
    actions: stage.tab === 'employee'
      ? [stageAction(stage)]
      : [stageAction(stage), { label: '查看劳动合同', tab: 'employee', resource: 'contracts' }],
    employeeKey,
  }
}

function memberPeople(members: readonly HrRecordRow[] | undefined, stage: StageMeta, highlight: string): readonly HrStagePerson[] {
  if (members === undefined) return []
  const membersList: HrStagePerson[] = []
  for (const row of members) {
    if (scalarText(row.lifecycle_status) !== stage.rosterStatus) continue
    const employeeKey = rowId(row)
    if (employeeKey === undefined) continue
    const name = memberText(row, 'nickname', 'employee_no') ?? `员工 #${employeeKey}`
    const department = memberText(row, 'department_name')
    const position = memberText(row, 'position_name')
    const subtitle = [stage.statuses[0] ?? stage.label, department, position]
      .filter((part): part is string => part !== undefined && part !== '' && part !== '—')
      .join(' · ')
    const detail = memberDetail(name, stage, highlight, employeeKey)
    membersList.push({
      id: `member:${stage.key}:${employeeKey}`,
      title: name,
      subtitle,
      meta: '员工主档 · 当前生命周期状态',
      status: stage.statuses[0] ?? stage.label,
      statusTone: stage.key === 'exit' ? 'warn' : 'accent',
      tags: [{ label: stage.statuses[0] ?? stage.label, tone: stage.key === 'exit' ? 'warn' : 'accent' }],
      detail,
      employeeKey,
    })
  }
  return membersList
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

/**
 * 从生命周期概览与员工主档生成聚焦入口、阶段列与可选中的人员对象。
 * @param board - 生命周期概览投影。
 * @param counts - 单据总数，用于补充入职任务等阶段关注。
 * @param members - 员工主档行；提供时按当前生命周期状态展示完整阶段名单，缺失时回退到最近变更事件。
 * @returns 阶段看板模型。
 */
export function hrStageBoard(board: HumanBoard, counts?: readonly HumanRecordCount[],
  members?: readonly HrRecordRow[]): HrStageBoard {
  const focuses: readonly HrStageFocus[] = FOCUS_DEFS.map((definition) => {
    const raw = cardValue(board, definition.cardLabel)
    const numeric = cardNumber(board, definition.cardLabel)
    return {
      key: definition.key, label: definition.label,
      value: raw === undefined ? '— — —' : `${raw} ${definition.unit}`,
      note: definition.note, tone: numeric !== undefined && numeric > 0 ? 'warn' : 'neutral',
      stage: definition.stage, target: definition.target,
    }
  })
  const stages: readonly HrStageColumn[] = STAGE_META.map((stage) => {
    const count = cardValue(board, stage.countLabel)
    const highlight = stageHighlight(board, stage.key, counts)
    const roster = memberPeople(members, stage, highlight)
    const rosterKeys = new Set(roster.flatMap(person => person.employeeKey === undefined ? [] : [person.employeeKey]))
    const rosterTitles = new Set(roster.map(person => person.title))
    const recentPeople: readonly HrStagePerson[] = (board.events ?? [])
      .filter(event => stage.statuses.includes(event.status))
      .flatMap((event) => {
        if ((event.employeeKey !== undefined && rosterKeys.has(event.employeeKey)) || rosterTitles.has(event.employee)) return []
        const id = `event:${stage.key}:${event.id}`
        const detail = personDetail(board, { id }, stage, highlight)
        return [{
          id, title: event.employee, subtitle: `${event.status} · ${event.date}`,
          meta: `最近变更记录 · ${stage.label}`, status: event.status,
          statusTone: stage.key === 'exit' ? 'warn' : 'accent' as const,
          tags: [{ label: event.status, tone: stage.key === 'exit' ? 'warn' : 'accent' as const }],
          detail,
          ...(event.employeeKey === undefined ? {} : { employeeKey: event.employeeKey }),
        }]
      })
    const people = members === undefined ? recentPeople : [...roster, ...recentPeople]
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
