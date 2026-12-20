/** 数字人本机唤醒词偏好。只持久化短句，监听状态由语音插件管理。 */
import { resolveWorkbenchTranslate, type WorkbenchTranslate } from '../shared/workbench-text.ts'
const key = 'yuanshu.avatar.wakePhrase'
const defaultPhrase = '你好，元枢'

/** 忽略断句，排除会占用语音控制指令的口令。 */
function parse(value: string, t: WorkbenchTranslate) {
  const phrase = value.normalize('NFKC').replace(/[\s，,。.!！?？、]/gu, '')
  if (!/^\p{Script=Han}{2,10}$/u.test(phrase)) return { error: t('avatar.wake.invalid') } as const
  if (['关闭唤醒', '结束对话', '退回待机', '停止对话'].includes(phrase)) return { error: t('avatar.wake.reserved') } as const
  return { phrase: phrase === '你好元枢' ? defaultPhrase : phrase } as const
}

/** 主窗口直接通知订阅者，数字人小窗通过同源存储事件同步。
 * @param translate - 当前语言的翻译函数；缺省回退中文。
 */
export function createWakePhraseStore(translate?: WorkbenchTranslate) {
  const t = resolveWorkbenchTranslate(translate)
  const listeners = new Set<() => void>()
  function getSnapshot(): string {
    try { return parse(window.localStorage.getItem(key) ?? '', t).phrase ?? defaultPhrase }
    catch { return defaultPhrase }
  }
  function notify() { for (const listener of listeners) listener() }
  function changed(event: StorageEvent) { if (event.key === key || event.key === null) notify() }
  return {
    defaultPhrase, getSnapshot,
    subscribe(this: void, listener: () => void) {
      if (!listeners.size) window.addEventListener('storage', changed)
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (!listeners.size) window.removeEventListener('storage', changed)
      }
    },
    save(value: string): string | undefined {
      const result = parse(value, t)
      if ('error' in result) return result.error
      try {
        if (result.phrase === defaultPhrase) window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, result.phrase)
      } catch { return t('avatar.wake.storageFailed') }
      notify()
      return undefined
    },
  }
}
