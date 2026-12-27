/** 主动助理只在已验证的员工范围内检查待办。 */
import type { Context } from '@deepseek-ai/cordis'
import type { AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { storageFor } from './source.ts'
import { muted, select } from './viewmodel.ts'

/** 等待平台助手服务，待办和语音插件可独立装卸。 */
export const inject = ['yuanshuAssistant']

/**
 * 对话期间保留未提醒状态，结束后重新读取。
 * @param assistant - 提供当前员工身份、提醒偏好和数字人可见性的助手服务。
 * @returns 停止查询、取消订阅并清空提醒状态的函数。
 */
export function start(assistant: AssistantService): () => void {
  const { preferences, visible, source, message, error } = assistant.reminders
  let lifetime = new AbortController()
  let storage: ReturnType<typeof storageFor> | undefined
  let owner = ''
  let valid = assistant.identityGuard()
  let busy = false
  let loading = false
  let syncing = false
  let startup = true
  let retry: ReturnType<typeof setTimeout> | undefined
  let retries = 0
  let detachVoice: (() => void) | undefined
  let fallback: ReturnType<typeof setTimeout> | undefined
  let allowSilent = false
  let expiry: ReturnType<typeof setTimeout> | undefined
  function clear() {
    clearTimeout(expiry)
    message.set('')
    assistant.voice.getSnapshot()?.cancelAnnouncement?.()
  }
  function ready() {
    const status = assistant.voice.getSnapshot()?.getSnapshot()
    return valid() && visible.getSnapshot() && !document.hidden && (!status || status.startsWith('待唤醒')
      || !['准备中', '正在开启麦克风', '聆听中', '识别中', '思考中', '正在回答', '准备聆听'].includes(status))
  }
  async function check() {
    const p = preferences.getSnapshot(), db = storage, provider = source.getSnapshot()
    if (busy || !db || !provider || !p?.enabled || !ready() || muted(p, Date.now())) return
    if (startup && p.speak && !assistant.voice.getSnapshot()?.announce && !allowSilent) {
      fallback ??= setTimeout(() => { allowSilent = true; void check() }, 5000)
      return
    }
    busy = true
    const { signal } = lifetime
    try {
      const snapshot = await provider.read(AbortSignal.any([signal, AbortSignal.timeout(16_000)]))
      if (signal.aborted || snapshot.owner !== owner || source.getSnapshot() !== provider) return
      const deliver = () => {
        const now = Date.now()
        if (signal.aborted || !ready() || muted(p, now) || preferences.getSnapshot() !== p) return
        const history = db.history(now)
        const result = select(snapshot.data, p, history, now, startup)
        db.record(result?.history ?? history)
        startup = false
        clearTimeout(fallback)
        error.set('')
        if (!result) return
        clear()
        message.set(result.text)
        expiry = setTimeout(clear, 15_000)
        if (p.speak) assistant.voice.getSnapshot()?.announce?.(result.speech)
      }
      if ('locks' in navigator) await navigator.locks.request(db.key, deliver)
      else deliver()
    } catch {
      if (!signal.aborted) { clear(); error.set('暂时无法检查待办，将在下一轮重试') }
    } finally { if (!signal.aborted) busy = false }
  }
  function sync() {
    clear()
    syncing = true
    preferences.set(storage?.read())
    syncing = false
    void check()
  }
  async function init() {
    if (loading || !assistant.account) return
    loading = true
    const { signal } = lifetime
    try {
      const key = await assistant.account(AbortSignal.any([signal, AbortSignal.timeout(15_000)]))
      if (signal.aborted || !valid()) return
      owner = key.replace(':', '-')
      storage = storageFor(key)
      error.set('')
      sync()
    } catch { if (!signal.aborted) error.set('暂时无法验证员工身份，请检查登录状态') }
    finally {
      if (!signal.aborted) {
        loading = false
        if (!storage && startup && retries++ < 4) retry = setTimeout(() => {
          if (!valid() && assistant.identityGuard()()) reset()
          else void init()
        }, 5000)
      }
    }
  }
  function reset() {
    clearTimeout(retry)
    lifetime.abort()
    lifetime = new AbortController()
    valid = assistant.identityGuard()
    storage = undefined
    startup = true
    clearTimeout(fallback)
    fallback = undefined
    allowSilent = false
    busy = loading = false
    sync()
    void init()
  }
  function changed(event: StorageEvent) {
    if (!valid()) reset()
    else if (event.key === storage?.key || event.key === null) sync()
  }
  const update = () => { if (!ready()) clear(); else void check() }
  function bindVoice() {
    detachVoice?.()
    detachVoice = assistant.voice.getSnapshot()?.subscribe(() => { if (startup && ready()) void check() })
    if (startup) void check()
  }
  bindVoice()
  const off = [assistant.voice.subscribe(bindVoice), assistant.identity.subscribe(reset), visible.subscribe(update),
    source.subscribe(update), preferences.subscribe(() => {
      const p = preferences.getSnapshot()
      if (!p || !storage || syncing || !valid()) return
      clear()
      try {
        storage.save(p)
        if (p.enabled) storage.record(storage.history(Date.now()))
        error.set('')
        void check()
      } catch { sync(); error.set('无法保存提醒偏好，请检查本机存储权限') }
    })]
  window.addEventListener('storage', changed)
  document.addEventListener('visibilitychange', update)
  const timer = setInterval(() => {
    if (!valid()) reset()
    else if (!storage) { clearTimeout(retry); void init() }
    else void check()
  }, 60_000)
  void init()
  return () => {
    lifetime.abort()
    detachVoice?.()
    clearTimeout(retry)
    clearTimeout(fallback)
    clearInterval(timer)
    window.removeEventListener('storage', changed)
    document.removeEventListener('visibilitychange', update)
    for (const dispose of off) dispose()
    clear()
    preferences.set(undefined)
  }
}

/** 跟随工作台插件释放监听。 */
export function apply(ctx: Context) { ctx.effect(() => start(ctx.yuanshuAssistant)) }
