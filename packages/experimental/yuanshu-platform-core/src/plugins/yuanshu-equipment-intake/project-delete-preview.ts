/** 项目以编码定位。凭据留在宿主，员工只看到后台给出的影响范围和保留项。 */
import { field } from '../../business-forms/model.ts'
import { ReportRequestError } from '../yuanshu-work-records/index.ts'

export const projectDeletePath = '/api/v1/apps/shaoshi/projects/{code}'

export function parseProjectPreview(body: unknown, code: string) {
  const data = field(body, 'data')
  const token = field(data, 'token'), name = field(data, 'project_name'), total = field(data, 'total')
  const blocked = field(data, 'blocked'), retained = field(data, 'retained_resources'), items = field(data, 'items')
  if (field(data, 'project_code') !== code || typeof name !== 'string' || typeof blocked !== 'boolean'
    || typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 || !Array.isArray(items)
    || !Array.isArray(retained) || !retained.every((row): row is string => typeof row === 'string')
    || (!blocked && (typeof token !== 'string' || !token.trim()))) throw new ReportRequestError(502)
  const impact = [`关联记录：${total}`, ...items.map((row: unknown) => JSON.stringify(row)), ...retained]
  if (blocked) impact.unshift('后台已阻止删除')
  const id = field(data, 'project_id')
  const identity = typeof id === 'string' || typeof id === 'number' ? { projectId: String(id) } : {}
  return { identity, token: typeof token === 'string' ? token : '', name, blocked, impact }
}
