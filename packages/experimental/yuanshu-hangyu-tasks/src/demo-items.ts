/** 航宇资料包模拟待办：仅提供演示初始内容，不读取或改写资料包基线。 */
import type { HangyuTodoItem, Priority } from './model.ts'
import type { HostLanguage } from './locale.ts'

type DemoRow = readonly [id: string, title: string, priority: Priority, dueAt: string, note: string]

/** 根据四厂驾驶舱的待办与经营决策整理八条模拟事项，日期保持资料包场景时间。 */
const ROWS: Record<HostLanguage, readonly DemoRow[]> = {
  zh: [
    ['handover', '风险：核对六安热处理交接承诺', 'P0', '2026-12-08T09:30:00+08:00', '合肥生产、质量与计划负责人收齐责任回执，明确恢复条件，再复核当班计划。'],
    ['capacity', '里程碑：复核替代炉次与质量放行条件', 'P0', '2026-12-08T17:00:00+08:00', '六安瓶颈影响合肥后序；复核替代炉次，确认跨厂协同交接窗口，方案尚待确认。'],
    ['materials', '跟进南昌补料到货与检验窗口', 'P1', '2026-12-09T17:00:00+08:00', '供应链确认供应商到货承诺与质量检验窗口，按客户交期复核保障顺序；待到货不等于可开工。'],
    ['contract', '会议：合肥新合同条款与产能承诺复核', 'P1', '2026-12-09T14:30:00+08:00', '精密支承组件年度框架合同尚未签订。销售、法务与经营负责人复核交期、毛利和履约条件。'],
    ['cash', '核对四厂逾期应收回款安排', 'P1', '2026-12-10T17:00:00+08:00', '财务与各厂经营负责人逐笔核对客户付款节点，形成回收安排；资料包场景逾期应收为 1,410 万元。'],
    ['inspection', '文档：确认天津发往合肥的检测资料清单', 'P2', '2026-12-08T09:30:00+08:00', '天津生产、质量与计划负责人确认保障条件、资料清单及交接时间，收齐责任人回执。'],
    ['maintenance', '复核合肥 MC-017 设备检修窗口', 'P2', '2026-12-12T12:00:00+08:00', '拟定检修窗口为 12:00—13:00。设备部核对班次与工单后再执行，不代表新增故障或已停机。'],
    ['resources', '核对合肥次日资源保障清单', 'P2', '2026-12-07T17:00:00+08:00', '核对物料齐套、设备窗口、岗位到岗和质量放行，缺项保留责任人与恢复时间。'],
  ],
  en: [
    ['handover', 'Risk: Verify Lu\'an heat treatment handover commitments', 'P0', '2026-12-08T09:30:00+08:00', 'Hefei production, quality, and planning leads collect responsibility acknowledgements, clarify recovery conditions, then review the current shift plan.'],
    ['capacity', 'Milestone: Review alternative heat batches and quality release conditions', 'P0', '2026-12-08T17:00:00+08:00', 'The Lu\'an bottleneck affects downstream Hefei operations; review alternative heat batches and confirm the cross-plant handover window. The plan is still pending confirmation.'],
    ['materials', 'Follow up on Nanchang replenishment arrivals and inspection windows', 'P1', '2026-12-09T17:00:00+08:00', 'Supply chain confirms supplier delivery commitments and quality inspection windows, and reviews priority by customer due dates; arrival does not mean work can start.'],
    ['contract', 'Meeting: Review Hefei new contract terms and capacity commitments', 'P1', '2026-12-09T14:30:00+08:00', 'The annual framework contract for precision support components has not been signed. Sales, legal, and operations leads review delivery dates, gross margin, and fulfillment terms.'],
    ['cash', 'Verify overdue accounts receivable collection plans for the four plants', 'P1', '2026-12-10T17:00:00+08:00', 'Finance and plant operations leads verify customer payment milestones item by item and form collection plans; the data pack scenario has CNY 14.1 million in overdue receivables.'],
    ['inspection', 'Document: Confirm the inspection document list from Tianjin to Hefei', 'P2', '2026-12-08T09:30:00+08:00', 'Tianjin production, quality, and planning leads confirm support conditions, the document list, and handover time, and collect owner acknowledgements.'],
    ['maintenance', 'Review Hefei MC-017 equipment maintenance window', 'P2', '2026-12-12T12:00:00+08:00', 'The proposed maintenance window is 12:00–13:00. The equipment department verifies shifts and work orders before execution; this does not indicate a new fault or an existing shutdown.'],
    ['resources', 'Verify Hefei next-day resource support checklist', 'P2', '2026-12-07T17:00:00+08:00', 'Verify material kitting, equipment windows, staffing, and quality release; record owners and recovery times for any gaps.'],
  ],
}

const AFFIX: Record<HostLanguage, { readonly title: string; readonly note: string }> = {
  zh: {
    title: '【模拟】',
    note: '模拟事项，来源：航宇智造运营资料包（2026-12-07 场景）；data/business-personal-events.json、data/executive-decisions.json。',
  },
  en: {
    title: '[Demo] ',
    note: 'Demo item, source: Hangyu Intelligent Manufacturing operations data pack (2026-12-07 scenario); data/business-personal-events.json, data/executive-decisions.json. ',
  },
}

function build(language: HostLanguage): HangyuTodoItem[] {
  const { title: titlePrefix, note: notePrefix } = AFFIX[language]
  return ROWS[language].map(([id, title, priority, dueAt, note]) => ({
    id: `hangyu-demo-${id}`, title: `${titlePrefix}${title}`, priority, dueAt: new Date(dueAt).toISOString(),
    note: `${notePrefix}${note}`, done: false, remindedAt: '2026-12-07T08:00:00.000Z',
    createdAt: '2026-12-07T08:00:00.000Z', updatedAt: '2026-12-07T08:00:00.000Z',
  }))
}

const BUILT: Record<HostLanguage, readonly HangyuTodoItem[]> = { zh: build('zh'), en: build('en') }
const BY_ID = new Map<string, { zh: HangyuTodoItem; en: HangyuTodoItem }>(
  BUILT.zh.flatMap((zh, index) => {
    const en = BUILT.en[index]
    return en === undefined ? [] : [[zh.id, { zh, en }] as const]
  }),
)

/**
 * 生成当前语言的八条模拟待办，时间与结构在两语言间保持一致。
 * @param language - 目标语言；缺省中文。
 * @returns 新的模拟待办数组。
 */
export function demoTodoItems(language: HostLanguage = 'zh'): HangyuTodoItem[] {
  return BUILT[language].map(item => ({ ...item }))
}

/**
 * 把一个模拟待办映射为目标语言；员工改过的标题或备注保持原样，其余字段不变。
 * @param item - 待办记录。
 * @param language - 目标语言。
 * @returns 映射后的待办；非模拟事项原样返回。
 */
export function localizeDemoTodoItem(item: HangyuTodoItem, language: HostLanguage): HangyuTodoItem {
  const pair = BY_ID.get(item.id)
  if (pair === undefined) return item
  const target = pair[language]
  const title = item.title === pair.zh.title || item.title === pair.en.title ? target.title : item.title
  const note = item.note === pair.zh.note || item.note === pair.en.note ? target.note : item.note
  return title === item.title && note === item.note ? item : { ...item, title, note }
}

/**
 * 按当前语言映射一组待办中的模拟事项。
 * @param items - 待办记录列表。
 * @param language - 目标语言。
 * @returns 映射后的新数组。
 */
export function localizeDemoTodoItems(items: readonly HangyuTodoItem[], language: HostLanguage): HangyuTodoItem[] {
  return items.map(item => localizeDemoTodoItem(item, language))
}
