/**
 * 我的工作数据层：通过宿主同源只读代理读取岗位档案、简报、风险任务与里程碑。
 *
 * 本模块是唯一知道接口路径、鉴权头与 localStorage 的位置，不依赖 React，
 * 不包含展示文案；各来源并行读取并独立降级，不补零、不伪造数据。
 */
import type { LoadResult } from './model.ts'
import type { MyWorkSnapshot, MyWorkSource } from './my-work-model.ts'
import { parseHomeRows, parseMyWorkProfile, parseWorkItems } from './my-work-parse.ts'
import { isAuthCurrent, readAuth, readSource, resolveSourceDeps, type SourceOptions } from './source-shared.ts'

/** 宿主只读代理路径。 */
const ROUTES = {
  profile: '/yuanshu-workbench/identity/profile',
  dashboard: '/yuanshu-workbench/home?section=dashboard',
  assistant: '/yuanshu-workbench/home?section=assistant',
  calendar: '/yuanshu-workbench/home?section=calendar',
} as const

/** 未登录或缺少租户上下文时的全受限快照。 */
function deniedSnapshot(): MyWorkSnapshot {
  const denied = <T>(): LoadResult<T> => ({ state: 'denied' })
  return {
    profile: denied(),
    briefing: denied(),
    items: denied(),
    milestones: denied(),
    loadedAt: Date.now(),
  }
}

/**
 * 创建我的工作线上数据源；各来源并行读取并独立降级。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 返回当前员工授权范围内的我的工作快照。
 */
export function createLiveMyWorkSource(options: SourceOptions = {}): MyWorkSource {
  const { fetchImpl, storage } = resolveSourceDeps(options)
  return {
    async load(signal: AbortSignal): Promise<MyWorkSnapshot> {
      const auth = readAuth(storage)
      if (auth === undefined) return deniedSnapshot()
      const read = <T>(url: string, parse: (body: unknown) => T | undefined) =>
        readSource(fetchImpl, url, auth.headers, signal, storage, auth, parse)
      const [profile, briefing, items, milestones] = await Promise.all([
        read(ROUTES.profile, parseMyWorkProfile),
        read(ROUTES.dashboard, parseHomeRows),
        read(ROUTES.assistant, parseWorkItems),
        read(ROUTES.calendar, parseHomeRows),
      ])
      signal.throwIfAborted()
      // 请求期间切换账号或租户时丢弃旧身份数据，避免回显上一个账号的投影。
      if (!isAuthCurrent(storage, auth)) return deniedSnapshot()
      return {
        profile,
        briefing,
        items,
        milestones,
        loadedAt: Date.now(),
      }
    },
  }
}
