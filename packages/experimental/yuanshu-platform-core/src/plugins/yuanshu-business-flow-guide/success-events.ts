/** 表单成功事件总线：只接收宿主事实，监听失败不能改变业务写入结果；不访问后台或模型。 */
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { BusinessSuccess } from './model.ts'
type Listener = (event: BusinessSuccess) => void
const listeners = new WeakMap<BusinessForms, Set<Listener>>()
/**
 * 按表单服务实例隔离成功事件。
 * @param forms - 产生后端回执的表单服务。
 * @param listener - 接收已确认结果的回调，异步失败由回调处理。
 * @returns 移除此监听的清理函数。
 */
export function onBusinessSuccess(forms: BusinessForms, listener: Listener): () => void {
  const set = listeners.get(forms) ?? new Set<Listener>()
  set.add(listener); listeners.set(forms, set)
  return () => { set.delete(listener) }
}
/**
 * 发布成功回执，不等待后续引导查询。监听失败不会改变保存结果。
 * @param forms - 仅通知该表单服务注册的监听器。
 * @param event - 宿主验证过的业务成功回执。
 */
export function publishBusinessSuccess(forms: BusinessForms, event: BusinessSuccess): void {
  for (const listener of listeners.get(forms) ?? []) {
    try { listener(event) } catch { /* 业务已提交，引导失败由监听方单独处理。 */ }
  }
}
