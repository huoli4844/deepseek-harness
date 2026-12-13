/** 航宇待办桌面提醒轮询；只检查并标记航宇独立清单。 */
import { fetchHangyuTodos, patchHangyuTodo } from './source.ts'

const INTERVAL_MS = 60_000
const MAX_PER_TICK = 3

/** 启动航宇待办提醒；权限未授予或数据源不可用时安静等待下一轮。 */
export function startHangyuTodoReminders(managed = () => false): () => void {
  let running = false
  const tick = async (): Promise<void> => {
    if (running || managed() || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    running = true
    try {
      const now = Date.now()
      const due = (await fetchHangyuTodos()).filter(item =>
        !item.done && item.remindedAt === null && item.dueAt !== null && Date.parse(item.dueAt) <= now)
      if (managed()) return
      for (const item of due.slice(0, MAX_PER_TICK)) {
        if (item.dueAt === null) continue
        const notification = new Notification('待办事项提醒', {
          body: `${item.title}\n时间节点：${new Date(item.dueAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`,
          tag: `hangyu-${item.id}`,
        })
        notification.onclick = () => { window.focus() }
      }
      await Promise.all(due.slice(0, MAX_PER_TICK).map(item => patchHangyuTodo(item.id, { reminded: true })))
    } catch {
      // 登录态或航宇路由暂不可用时，下一轮再试。
    } finally {
      running = false
    }
  }
  void tick()
  const timer = window.setInterval(() => { void tick() }, INTERVAL_MS)
  return () => { window.clearInterval(timer) }
}
