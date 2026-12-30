/**
 * 经营审批待办「我的工作」贡献：读取未完成的 DAG 审批任务与人工任务，
 * 交由宿主在概览与待办汇总页统一展示，点击事项跳转到经营工作台，不提供审批按钮或写操作。
 */
import type {
  MyWorkContributionData,
  MyWorkContributionItemsSource,
  PluginWorkItem,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { LoadResult, RawApprovals, RawApprovalTask } from './model.ts'
import { createExecutiveApprovalsSource } from './source.ts'

const EXECUTIVE_PANEL_ID = 'yuanshu-executive-center'
const DENIED_TEXT = '当前账号无权读取审批任务（需要审批任务只读权限），或登录状态已失效。'
const FAILURE_TEXT = '审批任务读取失败，请稍后刷新重试。'
const LOADING_TEXT = '正在读取审批待办……'

function beijingDateOnly(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  if (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed)) return trimmed
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/iu.test(trimmed) || !Number.isFinite(Date.parse(trimmed))) return undefined
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date(trimmed))
}

function toPluginItem(item: RawApprovalTask): PluginWorkItem {
  const dueDate = beijingDateOnly(item.expiresAt)
  return {
    id: `${item.kind}:${item.id}`,
    title: item.title,
    status: item.kind === 'approval' ? '审批任务' : '人工任务',
    summary: [
      item.nodeLabel === undefined ? '' : `节点 ${item.nodeLabel}`,
      item.approver === undefined ? '' : `审批人 ${item.approver}`,
      item.status === undefined ? '' : `状态 ${item.status}`,
    ].filter(part => part !== '').join(' · '),
    meta: [
      item.executionId === undefined ? '' : `执行 ${item.executionId}`,
      item.expiresAt === undefined ? '' : `到期 ${item.expiresAt}`,
      item.createdAt === undefined ? '' : `创建 ${item.createdAt}`,
    ].filter(part => part !== '').join(' · '),
    tone: 'warn',
    ...(dueDate === undefined ? {} : { dueDate }),
  }
}

/**
 * 将审批任务读取结果映射为我的工作贡献数据。
 * @param result - 审批任务读取结果。
 * @returns 贡献数据；受限与失败不伪装成空集合。
 */
export function executiveMyWorkData(result: LoadResult<RawApprovals>): MyWorkContributionData {
  const base = { loadingText: LOADING_TEXT, deniedText: DENIED_TEXT, failureText: FAILURE_TEXT }
  if (result.state !== 'ready') return { ...base, state: result.state, items: [] }
  const items = result.data.items.map(toPluginItem)
  return {
    ...base,
    state: 'ready',
    items,
    summary: `共 ${items.length} 项 · 仅展示未完成的审批与人工任务`,
    emptyText: '当前没有待处理的审批任务。',
  }
}

/**
 * 创建审批待办贡献数据源；可注入审批读取器用于离线验证。
 * @param source - 读取审批任务结果的函数。
 * @returns 供「我的工作」概览区块与待办汇总页使用的贡献数据源。
 */
export function createExecutiveMyWorkContribution(
  source: (signal: AbortSignal) => Promise<LoadResult<RawApprovals>> = createExecutiveApprovalsSource(),
): MyWorkContributionItemsSource {
  return {
    panelId: EXECUTIVE_PANEL_ID,
    openLabel: '打开经营工作台',
    async load(signal: AbortSignal): Promise<MyWorkContributionData> {
      return executiveMyWorkData(await source(signal))
    },
  }
}
