/** 人力待办「我的工作」数据源：读取 HR 字段契约、首页单据集合与当前员工身份，各来源独立降级。 */
import {
  BusinessReadError,
  createAccessRead,
  type PersonalAccess,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { fetchAllHrRecords } from './hr-derived-source.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { fetchHrSchema } from './hr-resource-source.ts'
import { parseHrSchemaMap } from './hr-resource-viewmodel.ts'

/** 人力待办快照：字段契约、单据记录、失败计数与当前员工身份。 */
export interface HumanMyWorkSnapshot {
  readonly schemaState: 'ready' | 'denied' | 'failure'
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly rows: Readonly<Record<string, readonly HrRecordRow[]>>
  readonly readyCount: number
  readonly deniedCount: number
  readonly failureCount: number
  readonly identity: PersonalAccess
}

/** 人力待办数据源依赖，测试可注入假实现在不访问网络的情况下验证降级。 */
export interface HumanMyWorkSourceDeps {
  readonly loadSchema?: ((signal: AbortSignal) => Promise<Readonly<Record<string, HrResourceSchema>>>) | undefined
  readonly loadRows?: ((resource: string, signal: AbortSignal) => Promise<readonly HrRecordRow[]>) | undefined
  readonly readAccess?: ((signal: AbortSignal) => Promise<PersonalAccess>) | undefined
}

/** 人力待办我的工作只需要有归属字段的四类单据；其余单据没有负责人字段，只属于岗位公共待办。 */
const HR_MY_WORK_RESOURCES = ['offboarding-tasks', 'onboarding-tasks', 'interviews', 'payroll-variance-tasks'] as const

function errorState(error: unknown): 'denied' | 'failure' {
  return error instanceof BusinessReadError && [401, 403].includes(error.status) ? 'denied' : 'failure'
}

/**
 * 创建人力待办数据源；可注入字段契约、单据与身份读取器用于离线验证。
 * @param deps - 可替换的读取实现。
 * @returns 返回人力待办快照的读取函数。
 */
export function createHumanMyWorkSource(
  deps: HumanMyWorkSourceDeps = {},
): (signal: AbortSignal) => Promise<HumanMyWorkSnapshot> {
  const loadSchema = deps.loadSchema ?? (async (signal: AbortSignal) =>
    parseHrSchemaMap(await fetchHrSchema(signal)))
  const loadRows = deps.loadRows ?? fetchAllHrRecords
  const readAccess = deps.readAccess ?? createAccessRead(undefined, 'human access')
  return async (signal: AbortSignal): Promise<HumanMyWorkSnapshot> => {
    const rows: Record<string, readonly HrRecordRow[]> = {}
    const statuses: Record<string, 'ready' | 'denied' | 'failure'> = {}
    const schemaTask = loadSchema(signal).then(
      schemaMap => ({ state: 'ready' as const, schemaMap }),
      (error: unknown) => {
        signal.throwIfAborted()
        console.warn('[yuanshu] human my-work schema failed', error instanceof Error ? error.name : 'unknown error')
        return { state: errorState(error), schemaMap: {} }
      },
    )
    const identityTask = readAccess(signal).then(
      identity => identity,
      (error: unknown): PersonalAccess => {
        signal.throwIfAborted()
        console.warn('[yuanshu] human my-work identity failed', error instanceof Error ? error.name : 'unknown error')
        return { state: 'failure' }
      },
    )
    const resourceTasks = HR_MY_WORK_RESOURCES.map(async (resource) => {
      try {
        rows[resource] = await loadRows(resource, signal)
        statuses[resource] = 'ready'
      } catch (error) {
        signal.throwIfAborted()
        statuses[resource] = errorState(error)
      }
    })
    const [schema, identity] = await Promise.all([schemaTask, identityTask, ...resourceTasks])
    signal.throwIfAborted()
    return {
      schemaState: schema.state,
      schemaMap: schema.schemaMap,
      rows,
      readyCount: Object.values(statuses).filter(state => state === 'ready').length,
      deniedCount: Object.values(statuses).filter(state => state === 'denied').length,
      failureCount: Object.values(statuses).filter(state => state === 'failure').length,
      identity,
    }
  }
}
