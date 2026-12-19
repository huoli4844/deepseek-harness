/**
 * 总经理工作台视图模型入口：把数据层快照组装为各页签展示模型。
 *
 * 纯函数，不依赖 React、网络或展示组件；档位判定集中在本层，展示层只负责渲染。
 */
import type { ExecutiveSnapshot } from '../model.ts'
import type { ExecutiveViewModel } from '../view-model.ts'
import { buildDecisionsModel } from './decisions.ts'
import { buildDrillViewModel } from './drill.ts'
import { buildCockpitViewModel, buildHomeMineModel } from './home.ts'
import { buildOverviewViewModel } from './overview.ts'
import { buildReportsViewModel } from './reports.ts'
import { buildRisksViewModel } from './risks.ts'

/** 视图模型构造选项：容器保存筛选与选中状态后传入。 */
export interface BuildExecutiveViewModelOptions {
  readonly decisionQuery?: string | undefined
  readonly selectedDecisionId?: string | undefined
}

/** 把加载时间转为北京时间文本。 */
function formatLoadedAt(epoch: number): string {
  if (!Number.isFinite(epoch)) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date(epoch))
}

/**
 * 构造总经理工作台完整视图模型。
 * @param snapshot - 数据层加载得到的原始快照。
 * @param options - 决策队列筛选与选中状态。
 * @returns 各页签展示模型与数据更新时间。
 */
export function buildExecutiveViewModel(
  snapshot: ExecutiveSnapshot,
  options: BuildExecutiveViewModelOptions = {},
): ExecutiveViewModel {
  const decisions = buildDecisionsModel(snapshot.decisions, options.decisionQuery ?? '', options.selectedDecisionId)
  return {
    home: {
      mine: buildHomeMineModel(snapshot, decisions),
      cockpit: buildCockpitViewModel(snapshot),
    },
    overview: buildOverviewViewModel(snapshot),
    risks: buildRisksViewModel(snapshot, decisions),
    drill: buildDrillViewModel(),
    reports: buildReportsViewModel(),
    loadedAt: formatLoadedAt(snapshot.loadedAt),
  }
}
