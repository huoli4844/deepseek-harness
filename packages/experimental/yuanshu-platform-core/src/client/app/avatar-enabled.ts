/** 读取和保存本机租户的数字人开关，不依赖宿主或模型服务。 */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'

function preferenceKey(): string {
  return `yuanshu-avatar-enabled:${localStorage.getItem('yuanshu-active-tenant') ?? 'local'}`
}

/** 未明确开启时保持关闭。
 * @returns 当前租户保存的启用状态。
 */
export function avatarEnabled(): boolean {
  try { return localStorage.getItem(preferenceKey()) === 'true' }
  catch (_error) { return false }
}

/** 为同一插件实例的浮层与设置提供共享状态。
 * @returns 可订阅的开关，写入失败时在当前页面内仍然生效。
 */
export function createAvatarEnabledStore() {
  const store = createSnapshotStore(avatarEnabled())
  let key: string | undefined
  try { key = preferenceKey() }
  catch (_error) { /* 存储不可用时仅在当前页面应用设置。 */ }
  return {
    getSnapshot: () => store.getSnapshot(),
    subscribe: (listener: () => void) => store.subscribe(listener),
    set: (enabled: boolean) => {
      try { if (key !== undefined) localStorage.setItem(key, String(enabled)) }
      catch (_error) { /* 浏览器限制本地存储时仍允许关闭当前页面的数字人。 */ }
      store.set(enabled)
    },
  }
}
