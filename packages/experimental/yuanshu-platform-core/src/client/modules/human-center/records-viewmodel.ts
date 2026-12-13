/** 将 HR 单据分页 total 转为可展示条目；不合并不同资源的记录数。 */
import type { HumanRecordCount, HumanRecordResource } from './records-source.ts'
import type { HumanRecordItem } from './model.ts'

const labels: Readonly<Record<HumanRecordResource, string>> = {
  candidates: '候选人', offers: '录用单', 'onboarding-tasks': '入职任务', contracts: '劳动合同',
  'performance-results': '绩效结果', 'training-records': '培训记录',
  'payroll-runs': '工资批次', offboardings: '离职单',
}

/** 保持各业务资源原始顺序和读取状态。 */
export function humanRecordItems(counts: readonly HumanRecordCount[] | undefined): readonly HumanRecordItem[] {
  return (counts ?? []).map(item => ({ label: labels[item.resource], total: item.total, state: item.state }))
}
