/** 航宇待办 Host 插件入口；路由、对话工具与磁盘存储均由本插件独立拥有。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '../../yuanshu-platform-core/src/todos/identity.js'
import { registerHangyuTodoRoutes } from './routes.ts'
import { HangyuTodoStore } from './store.ts'
import { registerHangyuTodoTools } from './tools.ts'

/** Loader 插件标识。 */
export const name = 'yuanshu-hangyu-tasks'

/** 航宇待办路由依赖宿主统一的认证与 Web 服务。 */
export const inject = ['webServer', 'yuanshuTodoIdentity']

/** 注册航宇独立数据源，不连接少仕待办路由或文件。 */
export function apply(ctx: Context): void {
  const stores = new Map<string, HangyuTodoStore>()
  const store = (key: string) => {
    const instance = stores.get(key) ?? HangyuTodoStore.forOwner(key)
    stores.set(key, instance)
    return instance
  }
  registerHangyuTodoRoutes(ctx, store)
  ctx.inject(['tools'], (scope) => { registerHangyuTodoTools(scope, store) })
}
