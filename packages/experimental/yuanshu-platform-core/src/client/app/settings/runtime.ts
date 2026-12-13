/** 插件实例拥有的设置通道：共享配置快照和助手会话，不创建全局单例或访问后台。 */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { useWorkbenchPreferences } from './use-workbench-preferences.ts'

/** 由唯一配置容器发布的设置状态和修改回调。 */
export type WorkbenchPreferences = ReturnType<typeof useWorkbenchPreferences>

function channel<T>(initial: T) {
  const store = createSnapshotStore(initial, { flush: 'sync' })
  return { getSnapshot: () => store.getSnapshot(), subscribe: (listener: () => void) => store.subscribe(listener),
    set: (value: T) => { store.set(value) } }
}

/** 为当前插件实例创建共享通道，随插件卸载释放订阅。 */
export function createSettingsRuntime() {
  return {
    preferences: channel<WorkbenchPreferences | undefined>(undefined),
    session: channel<string | undefined>(undefined),
  }
}

/** 原生设置与岗位工作台使用的实例通道。 */
export type SettingsRuntime = ReturnType<typeof createSettingsRuntime>
