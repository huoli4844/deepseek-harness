/**
 * 人力待办「我的工作」贡献：按后台人力字段契约与归属字段筛出当前员工的有效待办，
 * 交由宿主在概览与待办汇总页统一展示，点击事项跳转到人力工作台，不执行写操作。
 */
import type {
  MyWorkContributionData,
  MyWorkContributionItemsSource,
  PluginWorkItem,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { hrHomeTodoActiveGroups, hrHomeTodoOwnershipGroups } from './home-todos-filter.ts'
import { hrHomeTodoGroups, type HrHomeTodoGroup, type HrHomeTodoItem } from './home-todos-viewmodel.ts'
import { beijingDateText } from './hr-workbench-viewmodel.ts'
import { createHumanMyWorkSource, type HumanMyWorkSnapshot } from './human-my-work-source.ts'

const HUMAN_PANEL_ID = 'yuanshu-human-center'
const DENIED_TEXT = '无法读取当前员工身份或权限，个人人力待办暂不可用。'
const FAILURE_TEXT = '人力待办读取失败，请稍后刷新重试。'
const LOADING_TEXT = '正在读取人力待办……'

function toPluginItem(group: HrHomeTodoGroup, item: HrHomeTodoItem): PluginWorkItem {
  return {
    id: `${group.id}:${item.key}`,
    title: item.title,
    status: group.title,
    summary: item.detail,
    meta: [
      item.overdue ? '已超期' : '',
      item.dueDate === undefined ? '' : `截止 ${item.dueDate}`,
    ].filter(part => part !== '').join(' · '),
    tone: item.overdue ? 'warn' : 'neutral',
    ...(item.dueDate === undefined ? {} : { dueDate: item.dueDate }),
  }
}

/**
 * 将人力待办快照映射为我的工作贡献数据；身份或字段契约不可用时返回受限或失败状态。
 * @param snapshot - 人力待办数据源快照。
 * @param today - 北京时间业务日期。
 * @returns 贡献数据。
 */
export function humanMyWorkData(snapshot: HumanMyWorkSnapshot, today: string): MyWorkContributionData {
  const base = {
    loadingText: LOADING_TEXT,
    deniedText: DENIED_TEXT,
    failureText: FAILURE_TEXT,
  }
  if (snapshot.identity.state !== 'ready') {
    return { ...base, state: snapshot.identity.state, items: [] }
  }
  if (snapshot.schemaState === 'denied') return { ...base, state: 'denied', items: [] }
  if (snapshot.schemaState === 'failure') return { ...base, state: 'failure', items: [] }
  if (snapshot.readyCount === 0) {
    return { ...base, state: snapshot.failureCount > 0 ? 'failure' : 'denied', items: [] }
  }
  const groups = hrHomeTodoGroups({
    rows: snapshot.rows,
    schemaMap: snapshot.schemaMap,
    today,
    currentUserId: snapshot.identity.userId,
  })
  const split = hrHomeTodoOwnershipGroups(hrHomeTodoActiveGroups(groups))
  const items = split.mine.flatMap(group => group.items.map(item => toPluginItem(group, item)))
  const publicCount = split.public.reduce((sum, group) => sum + group.count, 0)
  const overdueCount = split.mine.reduce((sum, group) => sum + group.overdueCount, 0)
  const incomplete = snapshot.deniedCount > 0 || snapshot.failureCount > 0
  return {
    state: 'ready',
    items,
    summary: `共 ${items.length} 项${overdueCount > 0 ? ` · 已超期 ${overdueCount} 项` : ''}${incomplete ? ' · 部分来源未就绪' : ''}`,
    loadingText: LOADING_TEXT,
    emptyText: incomplete
      ? '人力待办来源未全部就绪，当前无法确认是否还有未展示事项。'
      : publicCount > 0
        ? `当前没有分配给你的有效待办；岗位公共待办 ${publicCount} 项请在人力工作台查看。`
        : '当前没有分配给你的有效待办事项。',
    deniedText: DENIED_TEXT,
    failureText: FAILURE_TEXT,
  }
}

/**
 * 创建人力待办贡献数据源；可注入快照读取器与日期函数用于离线验证。
 * @param source - 读取人力待办快照的函数。
 * @param today - 当前北京时间业务日期函数。
 * @returns 供「我的工作」概览区块与待办汇总页使用的贡献数据源。
 */
export function createHumanMyWorkContribution(
  source: (signal: AbortSignal) => Promise<HumanMyWorkSnapshot> = createHumanMyWorkSource(),
  today: () => string = beijingDateText,
): MyWorkContributionItemsSource {
  return {
    panelId: HUMAN_PANEL_ID,
    openLabel: '打开人力工作台',
    async load(signal: AbortSignal): Promise<MyWorkContributionData> {
      return humanMyWorkData(await source(signal), today())
    },
  }
}
