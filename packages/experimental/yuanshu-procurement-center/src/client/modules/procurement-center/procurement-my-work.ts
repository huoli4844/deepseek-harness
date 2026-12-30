/**
 * 采购待办「我的工作」贡献：读取当前员工的订单、请购与供应商待办并映射为宿主统一事项，
 * 由宿主渲染概览区块与待办汇总页，点击事项跳转到采购工作台，不执行写操作。
 */
import type {
  MyWorkContributionData,
  MyWorkContributionItemsSource,
  PluginWorkItem,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProcurementT } from './model.ts'
import { procurementZh } from './procurement-locales.ts'
import { purchaseBoardZh } from './dashboard-locales.ts'
import { personalProcurementWorkbench, type ProcurementPersonalWorkbench } from './procurement-personal.ts'
import { createProcurementMyWorkSource, type ProcurementMyWorkSnapshot } from './procurement-my-work-source.ts'

const PROCUREMENT_PANEL_ID = 'yuanshu-procurement-center'
const labels: Readonly<Record<string, string>> = { ...procurementZh, ...purchaseBoardZh }
const t: ProcurementT = (key, params) => {
  let value = labels[key] ?? key
  for (const [name, item] of Object.entries(params ?? {})) value = value.replaceAll(`{${name}}`, String(item))
  return value
}

function toPluginItems(workbench: ProcurementPersonalWorkbench): readonly PluginWorkItem[] {
  return workbench.items.map(item => ({
    id: item.id,
    title: item.title,
    status: item.status,
    summary: item.summary,
    meta: [item.tags.join('、'), item.meta, item.side ?? ''].filter(part => part !== '').join(' · '),
    tone: item.statusTone,
    ...(item.side !== undefined && /^\d{4}-\d{2}-\d{2}$/u.test(item.side) ? { dueDate: item.side } : {}),
  }))
}

function toContributionData(workbench: ProcurementPersonalWorkbench): MyWorkContributionData {
  const kpi = workbench.kpis[0]
  return {
    state: workbench.state,
    items: toPluginItems(workbench),
    summary: kpi === undefined ? undefined : `${kpi.value} · ${kpi.detail}`,
    loadingText: '正在读取采购待办……',
    emptyText: workbench.notices.length > 0
      ? '采购待办来源未全部就绪，当前无法确认是否还有未展示事项。'
      : '当前没有分配给你的采购待办事项。',
    deniedText: '无法读取当前员工身份或权限，个人采购待办暂不可用。',
    failureText: '采购待办读取失败，请稍后刷新重试。',
  }
}

/**
 * 创建采购待办贡献数据源；可注入快照读取器用于离线验证。
 * @param loadSnapshot - 读取采购个人待办快照的函数。
 * @returns 供「我的工作」概览区块与待办汇总页使用的贡献数据源。
 */
export function createProcurementMyWorkContribution(
  loadSnapshot: (signal: AbortSignal) => Promise<ProcurementMyWorkSnapshot> = createProcurementMyWorkSource(),
): MyWorkContributionItemsSource {
  return {
    panelId: PROCUREMENT_PANEL_ID,
    openLabel: '打开采购工作台',
    async load(signal: AbortSignal): Promise<MyWorkContributionData> {
      const snapshot = await loadSnapshot(signal)
      return toContributionData(personalProcurementWorkbench(snapshot.data, snapshot.access, t))
    },
  }
}
