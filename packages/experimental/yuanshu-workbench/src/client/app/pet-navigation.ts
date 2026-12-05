/** 桌宠切换窗口时保存一次性目标页，避免新窗口丢失导航。 */
const key = 'yuanshu-pet-navigation-target'

/** 桌宠待办按钮请求打开我的任务。 */
export function queuePetTasks(): void {
  localStorage.setItem(key, 'tasks')
}

/** 工作台挂载后读取并清除一次性目标页。 */
export function consumePetTasks(): boolean {
  const target = localStorage.getItem(key)
  if (target !== 'tasks') return false
  localStorage.removeItem(key)
  return true
}

/** 窗口切换失败时取消待执行导航。 */
export function clearPetTasks(): void {
  localStorage.removeItem(key)
}
