/** 质量统计下钻只投影实际字段，排序分页由共享明细容器处理，不访问网络或执行写入。 */
/* oxlint-disable react-perf/jsx-no-new-function-as-prop -- 明细排序回调需要捕获当前指标。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { SummaryDetails } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityDictionaries, QualityMetric } from './model.ts'
import { qualityDetailRows } from './presentation.ts'

/** 复用公共明细交互，保持质量来源标识和中文业务字段。 */
export function QualityDetails({ metric, t, dictionaries, onClose }: {
  readonly metric: QualityMetric
  readonly t: WorkbenchT
  readonly dictionaries?: QualityDictionaries | undefined
  readonly onClose: () => void
}) {
  const columns = ['resource', 'code', 'name', 'status', 'conclusion', 'inspectedQty', 'defectiveQty',
    'disposition', 'quantity', 'category', 'created', 'deadline', 'project', 'arrival', 'inspection'] as const
  return <SummaryDetails title={t(`quality.${metric.id}`)} closeLabel={t('quality.close')}
    totalLabel={t('quality.total')} emptyLabel={t('quality.empty')} t={t} onClose={onClose}
    columns={columns.map(key => ({ key, label: t(`quality.${key}`), width: key === 'name' ? 240 : 160 }))}
    getRows={sort => qualityDetailRows(metric.records, t, sort, dictionaries)} />
}
