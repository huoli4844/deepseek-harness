/** 读取元枢岗位简报的正式指标契约；只做授权代理与数据校验，不生成展示值。 */

/** 简报指标，只包含顶栏需要的后台字段。 */
export interface BriefingMetric {
  readonly label: string
  readonly value: number
}

/** 带岗位来源的简报指标。 */
export interface PositionedBriefingMetric extends BriefingMetric {
  readonly position: string
}

interface PositionOption { readonly code: string; readonly title: string }

/** 读取当前账号可访问的岗位清单；失败时返回 undefined。 */
async function loadPositions(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal): Promise<readonly PositionOption[] | undefined> {
  try {
    const response = await fetch(`${api}/api/v1/apps/shaoshi/workbench/positions`, {
      headers: { ...headers, accept: 'application/json' }, redirect: 'error', signal,
    })
    if (!response.ok) return undefined
    const body: unknown = await response.json()
    if (typeof body !== 'object' || body === null || !('code' in body) || body.code !== 200
      || !('data' in body) || typeof body.data !== 'object' || body.data === null
      || !('options' in body.data) || !Array.isArray(body.data.options)) return undefined
    return body.data.options.flatMap((item: unknown) => {
      if (typeof item !== 'object' || item === null || !('code' in item) || !('title' in item)) return []
      return typeof item.code === 'string' && item.code !== ''
        && typeof item.title === 'string' && item.title !== ''
        ? [{ code: item.code, title: item.title }] : []
    })
  } catch {
    return undefined
  }
}

/** 通过当前员工凭据读取岗位简报；接口失败或契约不符时返回 undefined。 */
export async function loadBriefingMetrics(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal, position?: string): Promise<readonly BriefingMetric[] | undefined> {
  try {
    const url = new URL(`${api}/api/v1/apps/shaoshi/workbench/briefing`)
    if (position !== undefined) url.searchParams.set('position', position)
    const response = await fetch(url.toString(), {
      headers: { ...headers, accept: 'application/json' }, redirect: 'error', signal,
    })
    if (!response.ok) return undefined
    const body: unknown = await response.json()
    if (typeof body !== 'object' || body === null || !('code' in body) || body.code !== 200
      || !('data' in body) || typeof body.data !== 'object' || body.data === null
      || !('kpis' in body.data) || !Array.isArray(body.data.kpis)) return undefined
    return body.data.kpis.flatMap((item: unknown) => {
      if (typeof item !== 'object' || item === null || !('label' in item) || !('value' in item)) return []
      return typeof item.label === 'string' && item.label.trim() !== ''
        && typeof item.value === 'number' && Number.isSafeInteger(item.value)
        ? [{ label: item.label, value: item.value }] : []
    })
  } catch {
    return undefined
  }
}

/** 汇总当前账号可访问岗位的全部简报指标；单个岗位失败时不展示不完整结果。 */
export async function loadAllBriefingMetrics(api: string, headers: Readonly<Record<string, string>>,
  signal: AbortSignal): Promise<readonly PositionedBriefingMetric[] | undefined> {
  const positions = await loadPositions(api, headers, signal)
  if (positions === undefined) return undefined
  const metrics: PositionedBriefingMetric[] = []
  for (let index = 0; index < positions.length; index += 4) {
    const batch = positions.slice(index, index + 4)
    const results = await Promise.all(batch.map(position => loadBriefingMetrics(api, headers, signal, position.code)))
    if (results.some(items => items === undefined)) return undefined
    results.forEach((items, batchIndex) => {
      const position = batch[batchIndex]
      if (position !== undefined) metrics.push(...(items ?? []).map(item => ({ ...item, position: position.title })))
    })
  }
  return metrics
}
