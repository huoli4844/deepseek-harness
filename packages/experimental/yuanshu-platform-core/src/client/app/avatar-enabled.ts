/** 本分支固定关闭数字人，不读取或保存本机启用偏好，也不依赖宿主或模型服务。 */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'

/** 为同一插件实例的浮层与设置提供固定关闭的共享状态。
 * @returns 始终关闭且忽略开启请求的开关。
 */
export function createAvatarEnabledStore() {
  const store = createSnapshotStore(false)
  return {
    getSnapshot: () => store.getSnapshot(),
    subscribe: (listener: () => void) => store.subscribe(listener),
    set: (_enabled: boolean) => {
      store.set(false)
    },
  }
}
