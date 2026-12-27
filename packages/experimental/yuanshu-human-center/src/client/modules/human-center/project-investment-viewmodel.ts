/** 项目人力投入汇总；只用批准工时及原始计价成本，不按工资或分配比例推算项目成本。 */
import type { ManagementPeriod } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { periodContains } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { managementDate, managementMoneyCents, managementId } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HumanProjectEvidence, HumanRead } from './decision-model.ts'

/** 各项目独立标注完整性，未读完或无计价依据不显示伪造零成本。 */
export function projectInvestment(read: HumanRead<readonly HumanProjectEvidence[]> | undefined, month: string, mode: ManagementPeriod = 'month'): readonly ArchiveRow[] {
  if (read?.state !== 'ready') return []
  return read.data.map((project) => {
    const data = project.labor.state === 'ready' ? project.labor.data : undefined
    const datesKnown = data?.every(row => managementDate(row.work_date) !== undefined) === true
    const rows = data?.filter(row => periodContains(managementDate(row.work_date)?.slice(0, 7), month, mode) && row.status === 'approved')
    const hoursKnown = rows?.every(row => (typeof row.hours === 'number' || typeof row.hours === 'string' && row.hours.trim())
      && Number.isFinite(Number(row.hours)) && Number(row.hours) >= 0) === true
    const people = rows?.every(row => managementId(row.user_id))
      ? new Set(rows.map(row => managementId(row.user_id))).size : undefined
    const costKnown = rows !== undefined && rows.length > 0 && rows.every(row => managementMoneyCents(row.cost_amount) !== undefined)
    const cost = costKnown ? rows.reduce((sum, row) => sum + (managementMoneyCents(row.cost_amount) ?? 0n), 0n) : undefined
    return { key: project.code, cells: { code: project.code, name: project.name,
      people: datesKnown ? people : undefined,
      hours: datesKnown && hoursKnown ? rows.reduce((sum, row) => sum + Number(row.hours), 0) : undefined,
      cost: datesKnown && cost !== undefined ? Number(cost) / 100 : undefined,
      state: project.labor.state === 'denied' ? '权限受限' : project.labor.state === 'loading' ? '正在读取'
        : !datesKnown || !hoursKnown ? '数据待核实' : !costKnown ? '工时可核实，计价成本待补齐' : '批准工时及计价成本已核实',
    } }
  })
}
