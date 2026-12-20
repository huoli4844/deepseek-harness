/** 主动助理只在已验证的员工范围内检查待办。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { createLocaleScope, type AssistantService, type AvatarVoice, type LocaleText }
  from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { AVATAR_PROACTIVE_NAMESPACE, defaultZhText, en, zh } from './locales.ts'
import { storageFor } from './source.ts'
import { muted, select } from './viewmodel.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 主动提醒的文案、播报与错误提示。 */
    'yuanshu.avatarProactive': keyof typeof en
  }
}

/** 等待平台助手与语言服务，待办和语音插件可独立装卸。 */
export const inject = ['locale', 'yuanshuAssistant']

/** 语音处于播报或处理中时暂停提醒；阶段标识优先，兼容只有文本状态的实现。 */
const ACTIVE_PHASES = ['preparing', 'starting', 'listening', 'recognizing', 'thinking', 'answering', 'settling']

/** 读取语音阶段标识，旧实现没有该字段时返回 undefined。 */
function readPhase(voice: AvatarVoice): string | undefined {
  const read = 'phase' in voice ? voice.phase : undefined
  return typeof read === 'function' ? (read as () => string | undefined)() : undefined
}

/** 订阅员工、偏好和数字人可见性。对话期间保留未提醒状态，结束后重新读取。
 * @param assistant - 平台提供的助手与提醒通道。
 * @param t - 当前语言的翻译函数，缺省回退中文。
 * @returns 释放全部订阅与定时器的函数。
 */
export function start(assistant: AssistantService, t: LocaleText = defaultZhText) {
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
    if (!valid() || !visible.getSnapshot() || document.hidden) return false
    const current = assistant.voice.getSnapshot()
    if (current === undefined) return true
    const status = current.getSnapshot()
    const phase = readPhase(current)
    if (phase !== undefined) return phase === 'waiting' || !ACTIVE_PHASES.includes(phase)
    return !status || status.startsWith('待唤醒')
      || !['准备中', '正在开启麦克风', '聆听中', '识别中', '思考中', '正在回答', '准备聆听'].includes(status)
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
        const result = select(snapshot.data, p, history, now, startup, t)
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
      if (!signal.aborted) { clear(); error.set(t('proactive.error.check')) }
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
    } catch { if (!signal.aborted) error.set(t('proactive.error.identity')) }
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
      } catch { sync(); error.set(t('proactive.error.save')) }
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
export function apply(ctx: Context) {
  ctx.effect(() => ctx.locale.register(AVATAR_PROACTIVE_NAMESPACE, { en, zh }), 'yuanshu-avatar-proactive: locale')
  const { t } = createLocaleScope(ctx.locale, AVATAR_PROACTIVE_NAMESPACE)
  ctx.effect(() => start(ctx.yuanshuAssistant, t))
}
