/** 文件拆解阶段的只读占位；任何业务提交必须先替换为正式授权动作。 */
import type { DynamicCreate } from '../yuanshu-equipment-intake/dynamic-catalog.ts'

/** 不对应后台地址，也不能进入执行链。 */
export const ANALYSIS_ACTION: DynamicCreate = {
  operationId: 'yuanshu-batch-import-analysis-only', title: '分析文件', aliases: [], fields: [],
  path: '', permission: '', receiptField: '',
}

/** 明确区分文件预检草稿与可写入业务动作。 */
export function isAnalysisAction(action: DynamicCreate): boolean {
  return action.operationId === ANALYSIS_ACTION.operationId
}
