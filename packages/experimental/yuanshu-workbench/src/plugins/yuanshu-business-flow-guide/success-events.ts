/** 表单成功事件总线：只接收宿主事实，监听失败不能改变业务写入结果；不访问后台或模型。 */
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { BusinessSuccess } from './model.ts'
type Listener = (event: BusinessSuccess) => void
const listeners = new WeakMap<BusinessForms, Set<Listener>>()
/** 按插件运行时隔离监听，返回清理句柄。 */
export function onBusinessSuccess(forms: BusinessForms, listener: Listener): () => void {
  const set = listeners.get(forms) ?? new Set<Listener>()
  set.add(listener); listeners.set(forms, set)
  return () => { set.delete(listener) }
}
/** 发布明确成功事件；不等待引导查询，也不让引导故障变成保存失败。 */
export function publishBusinessSuccess(forms: BusinessForms, event: BusinessSuccess): void {
  for (const listener of listeners.get(forms) ?? []) {
    try { listener(event) } catch { /* 业务已提交，引导失败由监听方单独处理。 */ }
  }
}
