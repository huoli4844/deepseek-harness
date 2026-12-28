/** 人力工作台首页视图模型：把生命周期关注项整理为异常池、快捷入口与头部汇总文案，不访问网络或 React。 */
import { humanOpsFocuses } from './home-ops-viewmodel.ts'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HumanRoleMemberProfile } from './role-stats-source.ts'
import type { HumanPeopleInvestment } from './decision-model.ts'
import type { HumanBoard } from './model.ts'
import type { HrTabId } from './hr-resource-model.ts'

/** 异常池状态：需跟进、正常或指标待同步。 */
export type HrExceptionState = 'warn' | 'ok' | 'pending'

/** 异常池中的一条用工关注项。 */
export interface HrExceptionItem {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly state: HrExceptionState
  readonly stateLabel: string
  readonly hint: string
  readonly tab: HrTabId
  readonly resource: string
}

/** 人员投入与负荷卡片指标。 */
export interface HrPeopleInvestmentKpi {
  readonly id: string
  readonly label: string
  readonly value: string | undefined
  readonly detail: string
  readonly tone: 'primary' | 'info' | 'warn'
}

const INVESTMENT_EMPTY_DETAIL = '数据待就绪 · 来源：项目成员与工时'

/**
 * 把人员投入汇总转为 HRBP 工作台卡片指标。
 * @param investment - 人力决策看板中的人员投入汇总；尚未加载时为 undefined。
 * @returns 覆盖项目账号、超配账号、已分配未见工时、已批准工时与项目人力成本五项指标。
 */
export function peopleInvestmentKpis(
  investment: HumanPeopleInvestment | undefined,
): readonly HrPeopleInvestmentKpi[] {
  const accounts = investment?.accounts
  const overloaded = investment?.overloaded
  const noHoursData = investment?.recordedHours === 0
  const idle = noHoursData ? undefined : investment?.idle
  const hours = noHoursData ? undefined : investment?.hours
  const cost = investment?.cost
  const costDetail = investment !== undefined && investment.totalProjects > 0
    ? `已核实 ${String(investment.costProjects)}/${String(investment.totalProjects)} 个项目的计价成本`
    : '所选期间暂无可见项目成本'
  const noHoursDetail = '本期工时尚未录入或未同步，暂不判定未见工时'
  const items: readonly HrPeopleInvestmentKpi[] = [
    { id: 'accounts', label: '覆盖项目账号', tone: 'primary',
      value: accounts === undefined ? undefined : `${accounts.toLocaleString('zh-CN')} 个`,
      detail: '项目成员或工时中出现的项目账号' },
    { id: 'overloaded', label: '超配账号', tone: overloaded !== undefined && overloaded > 0 ? 'warn' : 'info',
      value: overloaded === undefined ? undefined : `${overloaded.toLocaleString('zh-CN')} 个`,
      detail: '当前分配比例合计超过 100%' },
    { id: 'idle', label: '已分配未见工时', tone: idle !== undefined && idle > 0 ? 'warn' : 'info',
      value: idle === undefined ? undefined : `${idle.toLocaleString('zh-CN')} 人`,
      detail: noHoursData ? noHoursDetail : '已分配项目但所选期间未见已提交工时' },
    { id: 'hours', label: '已批准工时', tone: 'info',
      value: hours === undefined ? undefined : `${hours.toLocaleString('zh-CN')} 小时`,
      detail: noHoursData ? '本期工时尚未录入或未同步' : '所选期间可见项目已批准工时' },
    { id: 'cost', label: '项目人力成本', tone: 'info',
      value: cost === undefined ? undefined : `${cost.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`,
      detail: costDetail },
  ]
  return items.map((item) => {
    if (item.value !== undefined) return item
    if ((item.id === 'idle' || item.id === 'hours') && noHoursData) return item
    return { ...item, detail: INVESTMENT_EMPTY_DETAIL }
  })
}

/** 首页快捷入口定义：直接打开业务域办理视图或单据台账。 */
export interface HrWorkbenchQuickLink {
  readonly id: string
  readonly label: string
  readonly hint: string
  readonly tab: HrTabId
  readonly resource?: string
  readonly view?: string
}

const BEIJING_DATE = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})

const WEEKDAY_LABELS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const

/** 按北京时间取当天日期 YYYY-MM-DD，避免设备时区导致日期偏移。 */
export function beijingDateText(now: Date = new Date()): string {
  return BEIJING_DATE.format(now)
}

/** 将 YYYY-MM-DD 转为工作台头部展示的中文日期与星期；无法解析时原样返回。 */
export function workbenchDateLabel(today: string): string {
  const parsed = Date.parse(`${today}T00:00:00Z`)
  if (!Number.isFinite(parsed)) return today
  const [year, month, day] = today.split('-')
  if (year === undefined || month === undefined || day === undefined) return today
  const weekday = WEEKDAY_LABELS[new Date(parsed).getUTCDay()] ?? ''
  return `${year} 年 ${Number(month)} 月 ${Number(day)} 日 ${weekday}`
}

/** 生成工作台头部“今日必须处理”汇总文案；未读取完成或失败时给出对应提示。 */
export function workbenchSummaryText(input: {
  readonly loaded: boolean
  readonly pending: boolean
  readonly total: number
  readonly overdue: number
  /** 今天到期的待办数；提供且大于 0 时在汇总中补充。 */
  readonly todayDue?: number | undefined
  /** 读取失败的待办队列数；大于 0 时在汇总中提示部分数据缺失。 */
  readonly failed?: number | undefined
  /** 超期超过 90 天的历史积压待办数。 */
  readonly history?: number | undefined
  /** 当前员工归属的个人待办数；与公共待办数同时提供时在汇总后补充拆分。 */
  readonly mine?: number | undefined
  /** 岗位公共待办数。 */
  readonly publicCount?: number | undefined
}): string {
  if (!input.loaded) return input.pending ? '正在读取待处理事项…' : '待处理事项读取失败，请稍后重试'
  const parts = [`有效待办 ${String(input.total)} 项`]
  if (input.overdue > 0) parts.push(`其中已超期 ${String(input.overdue)} 项`)
  if (input.todayDue !== undefined && input.todayDue > 0) parts.push(`今日到期 ${String(input.todayDue)} 项`)
  if (input.failed !== undefined && input.failed > 0) parts.push(`有 ${String(input.failed)} 个队列读取失败`)
  const base = parts.join('，')
  const split = input.mine === undefined || input.publicCount === undefined
    ? base : `${base}；我的待办 ${String(input.mine)} 项，岗位公共待办 ${String(input.publicCount)} 项`
  if (input.history === undefined || input.history <= 0) return split
  return `${split}；历史积压 ${String(input.history)} 项待清理`
}

/**
 * 把当前员工身份状态转为指挥区身份标签，只展示已获取的员工标识。
 * @param identity - 当前员工身份状态；尚未读取时为 undefined。
 * @param profile - 当前员工对应的成员档案，用于展示姓名与生效角色；缺省时只展示员工标识。
 * @returns 身份状态文案。
 */
export function workbenchIdentityLabel(identity: PersonalAccess | undefined, profile?: HumanRoleMemberProfile): string {
  if (identity === undefined || identity.state === 'loading') return '正在识别当前员工…'
  if (identity.state === 'ready') {
    if (profile === undefined) return `当前员工 · #${String(identity.userId)}`
    const roles = profile.roles.slice(0, 2).join(' / ')
    return roles === '' ? profile.name : `${profile.name} · ${roles}`
  }
  return identity.state === 'denied' ? '员工身份权限受限' : '员工身份读取失败'
}

function firstNumber(value: string): number | undefined {
  const matched = /^\s*(\d+(?:\.\d+)?)/u.exec(value)
  if (matched?.[1] === undefined) return undefined
  const parsed = Number(matched[1])
  return Number.isFinite(parsed) ? parsed : undefined
}

/**
 * 把生命周期概览中的用工关注项整理为异常池表格行。
 * @param board - 由生命周期概览生成的看板模型。
 * @returns 每条关注项保留真实值与缺失占位，并按数值标注需跟进或正常。
 */
export function humanExceptionPool(board: HumanBoard): readonly HrExceptionItem[] {
  return humanOpsFocuses(board).map((focus) => {
    if (focus.pending) {
      return {
        key: focus.key, label: focus.label, value: focus.value, state: 'pending', stateLabel: '数据待更新',
        hint: focus.note, tab: focus.tab, resource: focus.resource,
      }
    }
    const numeric = firstNumber(focus.value)
    const attention = numeric !== undefined && numeric > 0
    return {
      key: focus.key, label: focus.label, value: focus.value, state: attention ? 'warn' : 'ok',
      stateLabel: attention ? '需跟进' : '正常', hint: focus.note, tab: focus.tab, resource: focus.resource,
    }
  })
}

/** 人力工作台首页快捷入口：对应原型中 HRBP 每天发起或办理的高频动作。 */
export const HR_WORKBENCH_QUICK_LINKS: readonly HrWorkbenchQuickLink[] = [
  { id: 'employee-profile', label: '员工 360', hint: '查看档案、合同、绩效与风险', tab: 'employee', view: 'view:employee-profile' },
  { id: 'recruit-request', label: '入职需求', hint: '查看需求台账与招聘衔接', tab: 'recruit', resource: 'onboarding-requests' },
  { id: 'probation', label: '转正评估', hint: '跟进试用期届满与评估', tab: 'employee', view: 'view:probation-calendar' },
  { id: 'change', label: '员工变动', hint: '核对变动记录与审批状态', tab: 'employee', view: 'view:employee-changes' },
  { id: 'payroll', label: '查看工资表', hint: '进入工资表与发薪前核对', tab: 'payroll', view: 'view:payroll-sheet' },
  { id: 'exit', label: '离职人员', hint: '查看离职人员与交接看板', tab: 'exit', view: 'view:exit-employees' },
]
