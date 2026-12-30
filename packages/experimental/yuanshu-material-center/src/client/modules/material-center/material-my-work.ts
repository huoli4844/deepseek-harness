/**
 * 物资待办「我的工作」贡献：读取当前员工的到货收货与盘点任务并映射为宿主统一事项，
 * 由宿主渲染概览区块与待办汇总页，点击事项跳转到物资工作台，不执行写操作。
 */
import {
  createAccessRead,
  workbenchChinese,
  type MyWorkContributionData,
  type MyWorkContributionItemsSource,
  type PersonalAccess,
  type PluginWorkItem,
  type WorkbenchT,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialSnapshot } from './model.ts'
import { personalMaterialWorkbench, type MaterialPersonalWorkbench } from './material-personal.ts'
import { createMaterialMyWorkSource } from './material-my-work-source.ts'
import { materialDate } from './selectors.ts'

const MATERIAL_PANEL_ID = 'yuanshu-material-center'
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>(
  (value, [name, item]) => value.replaceAll(`{${name}}`, String(item)), String(workbenchChinese[key]))

/** 物资贡献数据源读取函数，可注入假实现验证结果。 */
export type MaterialContributionSource = (
  signal: AbortSignal,
  publish?: (data: MaterialSnapshot) => void,
) => Promise<MaterialSnapshot>

function toPluginItems(workbench: MaterialPersonalWorkbench): readonly PluginWorkItem[] {
  return workbench.items.map((item) => {
    const dueDate = materialDate(item.kind === 'arrival'
      ? item.source.record.arrived_date
      : item.source.record.planned_date)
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

function toContributionData(workbench: MaterialPersonalWorkbench): MyWorkContributionData {
  const kpi = workbench.kpis[0]
  return {
    state: workbench.state,
    items: toPluginItems(workbench),
    summary: kpi === undefined ? undefined : `${kpi.value} · ${kpi.detail}`,
    loadingText: '正在读取物资待办……',
    emptyText: workbench.notices.length > 0
      ? '物资待办来源未全部就绪，当前无法确认是否还有未展示事项。'
      : '当前没有分配给你的物资待办事项。',
    deniedText: '无法读取当前员工身份或权限，个人物资待办暂不可用。',
    failureText: '物资待办读取失败，请稍后刷新重试。',
  }
}

/**
 * 创建物资待办贡献数据源；可注入快照与身份读取器用于离线验证。
 * @param source - 读取物资快照的函数。
 * @param access - 读取当前员工身份与权限的函数。
 * @returns 供「我的工作」概览区块与待办汇总页使用的贡献数据源。
 */
export function createMaterialMyWorkContribution(
  source: MaterialContributionSource = createMaterialMyWorkSource(),
  access: (signal: AbortSignal) => Promise<PersonalAccess> = createAccessRead(undefined, 'material access'),
): MyWorkContributionItemsSource {
  return {
    panelId: MATERIAL_PANEL_ID,
    openLabel: '打开物资工作台',
    async load(signal: AbortSignal): Promise<MyWorkContributionData> {
      const [snapshot, accessState] = await Promise.all([source(signal), access(signal)])
      return toContributionData(personalMaterialWorkbench(snapshot, accessState, t))
    },
  }
}
