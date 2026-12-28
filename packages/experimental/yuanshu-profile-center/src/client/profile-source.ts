/**
 * 个人中心数据层：读取身份、档案、岗位、任职与员工权限只读数据。
 *
 * 本模块是唯一知道接口路径、鉴权头与 localStorage 的位置，不依赖 React，
 * 不包含展示文案；员工权限使用 POST 请求并校验请求期间是否发生身份切换。
 */
import type { LoadResult } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProfileSnapshot, ProfileSource, RawPositionAssignment } from './profile-model.ts'
import {
  parseEmployeeAccess,
  parseIdentityMe,
  parseIdentityProfile,
  parsePositionAssignments,
  parsePositionDefinitions,
} from './profile-parse.ts'
import { isAuthCurrent, readAuth, readSource, resolveSourceDeps, type SourceOptions } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 宿主只读代理路径。 */
const ROUTES = {
  me: '/yuanshu-workbench/identity/me',
  profile: '/yuanshu-workbench/identity/profile',
  positions: '/yuanshu-workbench/identity/positions',
  assignments: '/yuanshu-workbench/user-positions',
  access: '/yuanshu-workbench/employee-access',
} as const

/** 未登录或缺少租户上下文时的全受限快照。 */
function deniedSnapshot(): ProfileSnapshot {
  const denied = <T>(): LoadResult<T> => ({ state: 'denied' })
  return {
    me: denied(),
    profile: denied(),
    positions: denied(),
    assignments: denied(),
    access: denied(),
    loadedAt: Date.now(),
  }
}

/**
 * 创建个人中心线上数据源；各来源独立降级，任职记录缺失时按主接口状态降级。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 当前员工身份、岗位与权限只读快照数据源。
 */
export function createLiveProfileSource(options: SourceOptions = {}): ProfileSource {
  const { fetchImpl, storage } = resolveSourceDeps(options)
  return {
    async load(signal: AbortSignal): Promise<ProfileSnapshot> {
      const auth = readAuth(storage)
      if (auth === undefined) return deniedSnapshot()
      const read = <T>(
        url: string,
        parse: (body: unknown) => T | undefined,
        method = 'GET',
      ): Promise<LoadResult<T>> => readSource(fetchImpl, url, auth.headers, signal, storage, auth, parse, method)

      const [me, profile, positions, access] = await Promise.all([
        read(ROUTES.me, parseIdentityMe),
        read(ROUTES.profile, parseIdentityProfile),
        read(ROUTES.positions, parsePositionDefinitions),
        read(ROUTES.access, parseEmployeeAccess, 'POST'),
      ])

      let assignments: LoadResult<readonly RawPositionAssignment[]>
      if (me.state !== 'ready') {
        assignments = { state: me.state }
      } else {
        const result = await read(
          `${ROUTES.assignments}?user_id=${String(me.data.id)}`,
          parsePositionAssignments,
        )
        // 接口按 user_id 查询仍可能返回他人记录；仅保留本人或缺省归属的任职。
        assignments = result.state === 'ready'
          ? {
            state: 'ready',
            data: result.data.filter(row => row.userId === undefined || row.userId === me.data.id),
          }
          : result
      }

      signal.throwIfAborted()
      // 请求期间切换账号或租户时丢弃旧身份数据，避免回显上一个账号的资料与权限。
      if (!isAuthCurrent(storage, auth)) return deniedSnapshot()
      return {
        me,
        profile,
        positions,
        assignments,
        access,
        loadedAt: Date.now(),
      }
    },
  }
}
