/** 物资统计明细：选择对应来源的业务列，复用公共排序、拖列宽、分页和只读弹窗，不访问网络。 */
/* oxlint-disable react-perf/jsx-no-new-function-as-prop -- 明细排序回调需要捕获当前指标与快照。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { SummaryDetails } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialMetric, MaterialSnapshot } from './model.ts'
import { materialDetailRows } from './presentation.ts'

/** 明细仅展示对应业务需要的字段，总数表示当前结果记录数而非物料或仓库去重数。 */
export function MaterialDetails({ metric, data, t, onClose }: {
  readonly metric: MaterialMetric
  readonly data: MaterialSnapshot | undefined
  readonly t: WorkbenchT
  readonly onClose: () => void
}) {
  const sources = new Set(metric.records.map(item => item.resource))
  const columns = ['resource', 'code', 'name', 'status', 'created']
  if (sources.has('materials')) columns.push('type', 'level', 'category', 'unit', 'safetyStock')
  if (sources.has('inventory')) columns.push('materialId', 'warehouse', 'location', 'quantity', 'unit', 'safetyStock', 'batch')
  if (sources.has('arrivals')) columns.push('materialId', 'warehouse', 'arrivedQty', 'unit', 'batch', 'date')
  if (sources.has('stock-checks')) columns.push('warehouse', 'date')
  const columnKeys = ['resource', 'code', 'name', 'status', 'created', 'type', 'level', 'category', 'unit', 'safetyStock',
    'materialId', 'warehouse', 'location', 'quantity', 'batch', 'arrivedQty', 'date'] as const
  return <SummaryDetails title={t(`materialCenter.${metric.id}`)} closeLabel={t('materialCenter.close')}
    totalLabel={t('materialCenter.total')} emptyLabel={t('materialCenter.empty')} t={t} onClose={onClose}
    columns={columnKeys.filter(key => columns.includes(key)).map(key => ({ key, label: t(`materialCenter.${key}`),
      width: key === 'name' ? 240 : 160 }))} getRows={sort => materialDetailRows(metric.records, data, t, sort)} />
}
