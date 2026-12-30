/**
 * 财务待办「我的工作」贡献：读取财务工作台队列（付款申请、发票、项目预算与工资批次），
 * 映射为宿主统一事项并由宿主汇总展示，点击事项跳转到财务工作台，不执行写操作。
 */
import {
  financeMonths,
  periodMonths,
  type MyWorkContributionData,
  type MyWorkContributionItemsSource,
  type PluginWorkItem,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceSnapshot } from './model.ts'
import { createFinanceSource } from './source.ts'
import { financeBoard } from './viewmodel.ts'
import { financeQueue } from './finance-queue-viewmodel.ts'

const FINANCE_PANEL_ID = 'yuanshu-finance-center'
const DENIED_TEXT = '当前账号无权查看财务待办，或登录状态已失效。'
const FAILURE_TEXT = '财务待办读取失败，请稍后刷新重试。'

/** 财务贡献数据源读取函数，可注入假实现验证结果。 */
export type FinanceContributionSource = (
  signal: AbortSignal,
  publish?: (data: FinanceSnapshot) => void,
) => Promise<FinanceSnapshot>

function sourceState(snapshot: FinanceSnapshot): 'ready' | 'denied' | 'failure' {
  const states = [
    snapshot.projects.state,
    snapshot.invoices.state,
    snapshot.requests.state,
    snapshot.expenditure?.runs.state,
    snapshot.expenditure?.payroll.state,
  ].filter((state): state is 'ready' | 'denied' | 'failure' =>
    state === 'ready' || state === 'denied' || state === 'failure')
  if (states.includes('ready')) return 'ready'
  return states.every(state => state === 'denied') ? 'denied' : 'failure'
}

function failureData(): MyWorkContributionData {
  return {
    state: 'denied',
    items: [],
    loadingText: '正在读取财务待办……',
    deniedText: DENIED_TEXT,
    failureText: FAILURE_TEXT,
  }
}

/**
 * 创建财务待办贡献数据源；可注入财务快照读取器与当前时间用于离线验证。
 * @param source - 读取财务快照的函数。
 * @param now - 当前时间函数，用于确定期间与到期分组。
 * @returns 供「我的工作」概览区块与待办汇总页使用的贡献数据源。
 */
export function createFinanceMyWorkContribution(
  source: FinanceContributionSource = createFinanceSource(),
  now: () => Date = () => new Date(),
): MyWorkContributionItemsSource {
  return {
    panelId: FINANCE_PANEL_ID,
    openLabel: '打开财务工作台',
    async load(signal: AbortSignal): Promise<MyWorkContributionData> {
      const snapshot = await source(signal)
      const current = now()
      const month = financeMonths(current).at(-1) ?? ''
      const mode = 'month' as const
      const board = financeBoard(snapshot, current, periodMonths(month, mode))
      const queue = financeQueue({ board, snapshot, month, mode, now: current })
      const state = sourceState(snapshot)
      if (state !== 'ready') {
        const failure = failureData()
        return state === 'denied' ? failure : { ...failure, state: 'failure' }
      }
      const items: PluginWorkItem[] = queue.items.map(item => ({
        id: item.id,
        title: item.title,
        status: item.status,
        summary: item.summary,
        meta: [
          item.amount === undefined ? '' : `${item.amountLabel ?? '金额'} ${item.amount}`,
          item.meta,
        ].filter(part => part !== '').join(' · '),
        tone: item.statusTone,
      }))
      const incomplete = queue.notices.length > 0
      return {
        state: 'ready',
        items,
        summary: `共 ${items.length} 项${incomplete ? ' · 部分来源未就绪' : ''}`,
        loadingText: '正在读取财务待办……',
        emptyText: incomplete
          ? '财务待办来源未全部就绪，当前无法确认是否还有未展示事项。'
          : '当前没有待处理的财务待办事项。',
        deniedText: DENIED_TEXT,
        failureText: FAILURE_TEXT,
      }
    },
  }
}
