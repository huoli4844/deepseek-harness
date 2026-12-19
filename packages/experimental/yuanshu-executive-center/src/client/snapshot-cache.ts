/** 总经理工作台快照的前端缓存：同租户与账号再次进入时先用上次数据，再后台刷新。 */
import type { ExecutiveSnapshot } from './model.ts'

interface CachedSnapshot {
  readonly key: string
  readonly snapshot: ExecutiveSnapshot
}

let cached: CachedSnapshot | undefined

function identityKey(): string | undefined {
  if (typeof localStorage === 'undefined') return undefined
  const token = localStorage.getItem('workbench-client-token') ?? ''
  const tenant = localStorage.getItem('yuanshu-active-tenant') ?? ''
  return token === '' || tenant === '' ? undefined : `${tenant}|${token}`
}

/**
 * 读取当前账号最近一次成功的总经理工作台快照。
 * @returns 命中时返回缓存快照，身份缺失或切换后返回 undefined。
 */
export function readExecutiveSnapshotCache(): ExecutiveSnapshot | undefined {
  const key = identityKey()
  return key !== undefined && cached?.key === key ? cached.snapshot : undefined
}

/**
 * 保存当前账号成功的总经理工作台快照。
 * @param snapshot - 最新加载完成的快照。
 */
export function writeExecutiveSnapshotCache(snapshot: ExecutiveSnapshot): void {
  const key = identityKey()
  if (key !== undefined) cached = { key, snapshot }
}
