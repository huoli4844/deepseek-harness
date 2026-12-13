/** 小窗切回工作台时只交接一次导航请求，不保存员工或待办内容。 */
import { switchWindowMode } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

const key = 'dsh-avatar3d.open-todos'

/** 独立小窗会被销毁，交由新窗口内当前租户的插件打开页面。 */
export async function openWorkbenchTodos(): Promise<void> {
  localStorage.setItem(key, String(Date.now()))
  try { await switchWindowMode('workbench') }
  catch (error) { localStorage.removeItem(key); throw error }
}

/** 丢弃过期意图，防止下次正常启动误跳转。 */
export function consumeTodoNavigation(): boolean {
  try {
    const value = localStorage.getItem(key)
    if (!value) return false
    localStorage.removeItem(key)
    const age = Date.now() - Number(value)
    return age >= 0 && age < 30_000
  } catch { return false }
}
