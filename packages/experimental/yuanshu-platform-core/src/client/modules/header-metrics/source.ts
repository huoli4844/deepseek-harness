/** 从宿主分别读取岗位简报与项目财务快照；只处理网络和契约校验，不决定展示文案。 */
import type { BriefingMetric, CeoFinanceSnapshot, HeaderMetricsData } from './model.ts'

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

function financeSnapshot(value: unknown): CeoFinanceSnapshot | undefined {
  const data = record(value)
  if (typeof data?.projectCount !== 'number' || !Number.isSafeInteger(data.projectCount)
    || data.projectCount < 0) return undefined
  const amount = (field: string): number | undefined => {
    const entry = data[field]
    return typeof entry === 'number' && Number.isFinite(entry) ? entry : undefined
  }
  const contractAmount = amount('contractAmount'), actualCost = amount('actualCost')
  const paidTotal = amount('paidTotal'), grossMargin = amount('grossMargin')
  const grossMarginRate = amount('grossMarginRate')
  const budgetTotal = amount('budgetTotal')
  const committedTotal = amount('committedTotal'), forecastTotal = amount('forecastTotal')
  const invoicedTotal = amount('invoicedTotal'), laborHours = amount('laborHours')
  const activeProjects = amount('activeProjects'), completedProjects = amount('completedProjects')
  return { projectCount: data.projectCount,
    ...(activeProjects === undefined || !Number.isSafeInteger(activeProjects) ? {} : { activeProjects }),
    ...(completedProjects === undefined || !Number.isSafeInteger(completedProjects) ? {} : { completedProjects }),
    ...(budgetTotal === undefined ? {} : { budgetTotal }),
    ...(contractAmount === undefined ? {} : { contractAmount }),
    ...(actualCost === undefined ? {} : { actualCost }),
    ...(grossMargin === undefined ? {} : { grossMargin }),
    ...(paidTotal === undefined ? {} : { paidTotal }),
    ...(grossMarginRate === undefined ? {} : { grossMarginRate }),
    ...(committedTotal === undefined ? {} : { committedTotal }),
    ...(forecastTotal === undefined ? {} : { forecastTotal }),
    ...(invoicedTotal === undefined ? {} : { invoicedTotal }),
    ...(laborHours === undefined ? {} : { laborHours }) }
}

/** 读取当前员工可访问的岗位简报指标。 */
export async function readBriefingMetrics(signal: AbortSignal): Promise<HeaderMetricsData | undefined> {
  const token = localStorage.getItem('workbench-client-token')
  if (token === null || token === '') return undefined
  try {
    const response = await fetch('/yuanshu-workbench/header-metrics', {
      headers: { authorization: `Bearer ${token}`,
        'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' },
      signal,
    })
    if (!response.ok) return undefined
    const body: unknown = await response.json()
    const responseData = record(body)
    if (responseData === undefined) return undefined
    const kpis = Array.isArray(responseData.kpis) ? responseData.kpis.flatMap((item: unknown): BriefingMetric[] => {
      if (typeof item !== 'object' || item === null || !('label' in item) || !('value' in item)) return []
      return typeof item.label === 'string' && item.label.trim() !== ''
        && typeof item.value === 'number' && Number.isSafeInteger(item.value)
        ? [{ label: item.label, value: item.value,
          ...('position' in item && typeof item.position === 'string' ? { position: item.position } : {}) }] : []
    }) : undefined
    return kpis === undefined ? undefined : { kpis }
  } catch {
    return undefined
  }
}

/** 读取当前员工获准查看的项目财务汇总；不可用时留空。 */
export async function readCeoFinance(signal: AbortSignal): Promise<CeoFinanceSnapshot | undefined> {
  const token = localStorage.getItem('workbench-client-token')
  if (token === null || token === '') return undefined
  try {
    const response = await fetch('/yuanshu-workbench/header-metrics?section=finance', {
      headers: { authorization: `Bearer ${token}`,
        'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' },
      signal,
    })
    if (!response.ok) return undefined
    const body: unknown = await response.json()
    return financeSnapshot(record(body)?.finance)
  } catch {
    return undefined
  }
}
