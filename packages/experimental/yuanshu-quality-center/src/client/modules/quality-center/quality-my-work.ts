/**
 * 质量待办「我的工作」贡献：读取当前员工负责或检验的质量事项并映射为宿主统一事项，
 * 由宿主渲染概览区块与待办汇总页，点击事项跳转到质量工作台，不执行写操作。
 */
import {
  workbenchChinese,
  type MyWorkContributionData,
  type MyWorkContributionItemsSource,
  type PluginWorkItem,
  type WorkbenchT,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualitySnapshot } from './model.ts'
import { personalQualityWorkbench, type PersonalQualityWorkbench } from './quality-personal.ts'
import { createQualityMyWorkSource } from './quality-my-work-source.ts'
import { qualityDate } from './selectors.ts'

const QUALITY_PANEL_ID = 'yuanshu-quality-center'
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>(
  (value, [name, item]) => value.replaceAll(`{${name}}`, String(item)), String(workbenchChinese[key]))

/** 质量贡献数据源读取函数，可注入假实现验证结果。 */
export type QualityContributionSource = (
  signal: AbortSignal,
  publish?: (data: QualitySnapshot) => void,
) => Promise<QualitySnapshot>

function toPluginItems(workbench: PersonalQualityWorkbench): readonly PluginWorkItem[] {
  return workbench.items.map((item) => {
    const dueDate = qualityDate(item.record.deadline)
    return {
      id: item.id,
      title: item.title,
      status: item.status,
      summary: item.summary,
      meta: [...item.tags, item.meta, item.side ?? ''].filter(part => part !== '').join(' · '),
      tone: item.statusTone,
      ...(dueDate === undefined ? {} : { dueDate }),
    }
  })
}

function toContributionData(workbench: PersonalQualityWorkbench): MyWorkContributionData {
  const kpi = workbench.kpis[0]
  return {
    state: workbench.state,
    items: toPluginItems(workbench),
    summary: kpi === undefined ? undefined : `${kpi.value} · ${kpi.detail}`,
    loadingText: '正在读取质量待办……',
    emptyText: workbench.notices.length > 0
      ? '质量待办来源未全部就绪，当前无法确认是否还有未展示事项。'
      : '当前没有分配给你的质量待办事项。',
    deniedText: '无法读取当前员工身份或权限，个人质量待办暂不可用。',
    failureText: '质量待办读取失败，请稍后刷新重试。',
  }
}

/**
 * 创建质量待办贡献数据源；可注入质量快照读取器用于离线验证。
 * @param source - 读取质量个人待办快照的函数。
 * @returns 供「我的工作」概览区块与待办汇总页使用的贡献数据源。
 */
export function createQualityMyWorkContribution(
  source: QualityContributionSource = createQualityMyWorkSource(),
): MyWorkContributionItemsSource {
  return {
    panelId: QUALITY_PANEL_ID,
    openLabel: '打开质量工作台',
    async load(signal: AbortSignal): Promise<MyWorkContributionData> {
      const snapshot = await source(signal)
      return toContributionData(personalQualityWorkbench(snapshot, t))
    },
  }
}
