/** 人力管理数据入口；经授权只读目录查询云端，不直连数据库、不绕过权限。 */
import { completeBusinessRows } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { businessObject, BusinessReadError, scopedBusinessRead } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { boundedRead } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HumanDecisionSnapshot, HumanProjectEvidence, HumanRead } from './decision-model.ts'

async function safe<T>(run: () => Promise<T>, signal: AbortSignal): Promise<HumanRead<T>> {
  try { return { state: 'ready', data: await run() } } catch (error) {
    signal.throwIfAborted()
    if (error instanceof BusinessReadError && error.status === 409) throw error
    console.error('[yuanshu] human decision source failed', error)
    return { state: error instanceof BusinessReadError && [401, 403].includes(error.status) ? 'denied' : 'failure' }
  }
}
/** 每源独立发布；项目并发限制为二，明细完整分页后才进入分析。 */
export async function loadHumanDecisions(signal: AbortSignal,
  publish: (snapshot: HumanDecisionSnapshot) => void, injectedRead?: ReturnType<typeof scopedBusinessRead>) {
  const read = scopedBusinessRead(injectedRead)
  const pending = { state: 'loading' } as const
  let snapshot: HumanDecisionSnapshot = { people: pending, runs: pending, payroll: pending, projects: pending, updated: '' }
  const update = <K extends keyof HumanDecisionSnapshot>(key: K, value: HumanDecisionSnapshot[K]) => {
    signal.throwIfAborted()
    snapshot = { ...snapshot, [key]: value, updated: new Date().toISOString() }; publish(snapshot)
  }
  const hr = (resource: string) => completeBusinessRows(resource, signal,
    (name, params, taskSignal) => read('hr/{resource}', { ...params, resource: name }, taskSignal))
  const projects = async (): Promise<readonly HumanProjectEvidence[]> => {
    const rows = await completeBusinessRows('projects', signal, read)
    const evidence: HumanProjectEvidence[] = rows.map(row => ({
      code: String(row.code), name: String(row.name), members: pending, labor: pending,
    }))
    update('projects', { state: 'ready', data: [...evidence] })
    return boundedRead(rows, 2, signal, async (row, index, taskSignal) => {
      if (typeof row.code !== 'string' || !row.code || typeof row.name !== 'string') throw new Error('Invalid project identity')
      const code = row.code
      const members = await safe(async () => {
        const detail = await read('projects/{code}', { code }, taskSignal)
        if (!businessObject(detail) || !Array.isArray(detail.members) || !detail.members.every(businessObject)) {
          throw new Error('Invalid project members')
        }
        return detail.members
      }, taskSignal)
      const labor = await safe(() => completeBusinessRows('labor-hours', taskSignal,
        (_resource, params, querySignal) => read('projects/{code}/labor-hours', { ...params, code }, querySignal)), taskSignal)
      const result = { code, name: row.name, members, labor }
      evidence[index] = result
      update('projects', { state: 'ready', data: [...evidence] })
      return result
    })
  }
  await Promise.all([
    safe(() => hr('lifecycle'), signal).then((value) => { update('people', value) }),
    safe(() => hr('payroll-runs'), signal).then((value) => { update('runs', value) }),
    safe(() => hr('payroll-items'), signal).then((value) => { update('payroll', value) }),
    safe(projects, signal).then((value) => { update('projects', value) }),
  ])
  return snapshot
}
