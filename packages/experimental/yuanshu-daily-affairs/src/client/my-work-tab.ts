/** 我的工作页签请求总线：数字人提醒在切换主面板后定位到待办汇总页签。 */

/** 我的工作页面页签标识。 */
export type MyWorkTabId = 'overview' | 'affairs' | 'workbench' | 'calendar'

let pending: MyWorkTabId | undefined
const listeners = new Set<(tab: MyWorkTabId) => void>()

/**
 * 请求切换到指定页签；面板尚未挂载时暂存请求，挂载后消费。
 * @param tab - 目标页签。
 */
export function requestMyWorkTab(tab: MyWorkTabId): void {
  pending = tab
  for (const listener of listeners) listener(tab)
}

/**
 * 读取并清除尚未消费的页签请求。
 * @returns 尚未消费的页签；没有请求时返回 undefined。
 */
export function takeMyWorkTabRequest(): MyWorkTabId | undefined {
  const value = pending
  pending = undefined
  return value
}

/**
 * 订阅页签切换请求。
 * @param listener - 收到目标页签时触发。
 * @returns 取消订阅函数。
 */
export function subscribeMyWorkTab(listener: (tab: MyWorkTabId) => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
