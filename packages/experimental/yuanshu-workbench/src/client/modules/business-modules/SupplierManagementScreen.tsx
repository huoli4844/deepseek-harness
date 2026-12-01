/** 供应商管理页面：展示供应商统计与评分；不承载档案表格或写操作。 */
import type { WorkbenchT } from '../../app/page-api.ts'
import { SupplierStatsPanel } from './SupplierStatsPanel.tsx'
import { SupplierScorePanel } from './SupplierScorePanel.tsx'
import { useSupplierStats } from './use-supplier-stats.ts'
import css from './business-modules.module.css'

/** 渲染供应商统计与评分概览。 */
export function SupplierManagementScreen({ t }: { readonly t: WorkbenchT }) {
  const stats = useSupplierStats(0)
  return <div className={css.businessModulePage}>
    <SupplierStatsPanel stats={stats.stats} status={stats.status} t={t} />
    <SupplierScorePanel stats={stats.stats} status={stats.status} filter={stats.filter}
      onFilter={stats.setFilter} onRefresh={stats.refresh} t={t} />
  </div>
}
