/** 数字人本机唤醒词偏好。只持久化短句，监听状态由语音插件管理。 */
const key = 'yuanshu.avatar.wakePhrase'
const defaultPhrase = '你好，元枢'

/** 忽略断句，排除会占用语音控制指令的口令。 */
function parse(value: string) {
  const phrase = value.normalize('NFKC').replace(/[\s，,。.!！?？、]/gu, '')
  if (!/^\p{Script=Han}{2,10}$/u.test(phrase)) return { error: '请输入 2 到 10 个汉字' } as const
  if (['关闭唤醒', '结束对话', '退回待机', '停止对话'].includes(phrase)) return { error: '该短句用于控制语音对话，请换一个唤醒词' } as const
  return { phrase: phrase === '你好元枢' ? defaultPhrase : phrase } as const
}

/** 主窗口直接通知订阅者，数字人小窗通过同源存储事件同步。 */
export function createWakePhraseStore() {
  const listeners = new Set<() => void>()
  function getSnapshot(): string {
    try { return parse(window.localStorage.getItem(key) ?? '').phrase ?? defaultPhrase }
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
      const result = parse(value)
      if ('error' in result) return result.error
      try {
        if (result.phrase === defaultPhrase) window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, result.phrase)
      } catch { return '无法写入本机设置，请检查存储权限' }
      notify()
      return undefined
    },
  }
}
