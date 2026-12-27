/** 人力单据资源概览数据源：读取 /hr/{resource}/overview，仅解析指标与状态分布。 */
import { BusinessReadError, businessObject } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { readHrReadonlyData } from './hr-readonly-source.ts'
import type { HrResourceOverview, HrResourceOverviewMetric, HrResourceOverviewStage } from './hr-resource-overview-model.ts'

const HR_RESOURCE_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u

/**
 * 读取指定资源的概览数据；未授权或后台失败由调用方按状态处理。
 * @param resource - 单据资源标识。
 * @param signal - 请求取消信号。
 * @returns 指标与状态分布；metrics、stages 缺失时视为响应无效。
 */
export async function fetchHrResourceOverview(resource: string, signal: AbortSignal): Promise<HrResourceOverview> {
  if (!HR_RESOURCE_PATTERN.test(resource)) throw new BusinessReadError(400)
  const data = await readHrReadonlyData(`/yuanshu-workbench/organization/hr-records/${resource}/overview`, signal)
  if (!businessObject(data) || !businessObject(data.metrics) || !Array.isArray(data.stages)) {
    throw new Error('资源概览响应无效')
  }
  const metrics: readonly HrResourceOverviewMetric[] = Object.entries(data.metrics)
    .flatMap(([key, value]): readonly HrResourceOverviewMetric[] => {
      if (value === null) return [{ key, value: null }]
      return typeof value === 'number' && Number.isFinite(value) ? [{ key, value }] : []
    })
  const stages: readonly HrResourceOverviewStage[] = data.stages.flatMap((entry): readonly HrResourceOverviewStage[] => {
    if (!businessObject(entry) || typeof entry.status !== 'string' || entry.status === '') return []
    if (typeof entry.count !== 'number' || !Number.isFinite(entry.count) || entry.count < 0) return []
    return [{ status: entry.status, count: entry.count }]
  })
  return { metrics, stages }
}
