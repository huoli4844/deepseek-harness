/** 管理一次连续对话，取消后丢弃在途结果，不操作输入框或浮窗。 */
import type { AvatarVoice, LocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { VoicePorts } from './model.ts'
import { defaultZhText, type AvatarVoiceLocaleKey } from './locales.ts'
import { createReplyQueue } from './reply-queue.ts'
import { isWakePhrase } from './wake.ts'

/** 语音阶段标识：跨插件判断监听状态时不受界面语言影响。 */
export type AvatarVoicePhase = 'preparing' | 'starting' | 'listening' | 'recognizing' | 'thinking' | 'answering' | 'settling' | 'waiting'

/** 带阶段标识的语音端口；阶段读取由控制器提供，界面状态仍按当前语言输出。 */
export interface AvatarVoiceWithPhase extends AvatarVoice {
  /** 当前状态阶段；错误与空闲返回 undefined。 */
  readonly phase: () => AvatarVoicePhase | undefined
}

/** 语音控制器可选依赖：翻译函数与语言切换订阅。 */
export interface VoiceOptions {
  /** 当前语言的翻译函数；缺省回退中文。 */
  readonly translate?: LocaleText
  /** 订阅语言变化，用于在状态停留时按新语言重新发布文案。 */
  readonly subscribeLocale?: (listener: () => void) => () => void
}

/** 内部状态：可翻译的键或直接显示的本地提示文本。 */
interface VoiceState {
  readonly key?: AvatarVoiceLocaleKey
  readonly params?: Record<string, string>
  readonly text?: string
}

const PHASES: Partial<Record<AvatarVoiceLocaleKey, AvatarVoicePhase>> = {
  'status.preparing': 'preparing',
  'status.openingMicrophone': 'starting',
  'status.listening': 'listening',
  'status.recognizing': 'recognizing',
  'status.thinking': 'thinking',
  'status.answering': 'answering',
  'status.preparingListen': 'settling',
  'status.waiting': 'waiting',
}

/** 点击、身份切换和卸载共用同一个释放路径。
 * @param ports - 语音采集、识别、会话与播报端口。
 * @param options - 翻译函数与语言切换订阅，缺省使用中文。
 * @returns 可释放的数字人语音端口。
 */
export function createVoice(ports: VoicePorts, options: VoiceOptions = {}): AvatarVoiceWithPhase {
  const t = options.translate ?? defaultZhText
  const listeners = new Set<() => void>()
  let state: VoiceState = { text: '' }
  let active: AbortController | undefined
  let wakeEnabled = false
  let auto = ports.autoWake?.read() ?? false
  let pendingLogin: ReturnType<typeof setTimeout> | undefined
  options.subscribeLocale?.(() => {
    if (state.key === undefined) return
    for (const notify of listeners) notify()
  })
  function render(next: VoiceState): string {
    return next.key === undefined ? next.text ?? '' : t(next.key, next.params)
  }
  function preferWake(enabled: boolean) {
    auto = enabled
    ports.autoWake?.save(enabled)
  }
  function resumeWake() {
    clearTimeout(pendingLogin)
    if (active || !auto) return
    if (ports.guard()()) void start(true)
    else pendingLogin = setTimeout(resumeWake, 2000)
  }
  function finish() {
    stop()
    resumeWake()
  }
  let timeout: ReturnType<typeof setTimeout> | undefined
  let playback = 0
  let announcement = 0
  let microphone: ReturnType<VoicePorts['capture']> | undefined
  let tailUntil = 0
  let recovery: ReturnType<typeof setTimeout> | undefined
  function silence() {
    clearTimeout(recovery)
    microphone?.setMuted(true)
  }
  function recover(after?: () => void) {
    clearTimeout(recovery)
    tailUntil = Date.now() + 900
    if (!microphone) return
    recovery = setTimeout(() => {
      microphone?.setMuted(false)
      after?.()
    }, 900)
  }
  function cancelAnnouncement() {
    if (!announcement) return
    announcement = 0
    ports.speaker.cancel()
    recover()
    volume(0)
  }
  let caption = ''
  const meters = new Set<(rms: number) => void>()
  const volume = (rms: number) => { for (const meter of meters) meter(rms) }
  function publish(next: VoiceState): void {
    if (next.key !== 'status.answering') { caption = ''; volume(0) }
    state = next
    for (const notify of listeners) notify()
  }
  function stop(message = ''): void {
    clearTimeout(pendingLogin)
    ports.endConversation?.()
    cancelAnnouncement()
    clearTimeout(timeout)
    const previous = active
    if (state.key === 'status.answering') tailUntil = Date.now() + 900
    clearTimeout(recovery)
    microphone = undefined
    active = undefined
    wakeEnabled = false
    previous?.abort()
    publish({ text: message })
  }
  function phase(key: AvatarVoiceLocaleKey, seconds = 120): void {
    clearTimeout(timeout)
    timeout = setTimeout(() => { if (key === 'status.listening') finish(); else stop(t('status.timeout')) }, seconds * 1000)
    publish({ key })
  }
  async function start(wake = false): Promise<void> {
    clearTimeout(pendingLogin)
    cancelAnnouncement()
    wakeEnabled = wake
    const lifetime = new AbortController()
    active = lifetime
    const { signal } = lifetime
    let phrase = wake ? ports.wakePhrase?.getSnapshot() ?? '你好，元枢' : ''
    const waiting = (): VoiceState => ({ key: 'status.waiting', params: { phrase } })
    if (wake && ports.wakePhrase) {
      const store = ports.wakePhrase
      const unsubscribe = store.subscribe(() => {
        const standbyNow = state.key === 'status.waiting'
        phrase = store.getSnapshot()
        if (standbyNow) publish(waiting())
      })
      signal.addEventListener('abort', unsubscribe, { once: true })
    }
    const valid = ports.guard()
    const current = (): boolean => {
      if (signal.aborted) return false
      if (valid()) return true
      stop()
      return false
    }
    const watch = setInterval(current, 1000)
    signal.addEventListener('abort', () => { clearInterval(watch) }, { once: true })
    let recognize = ports.transcribe
    const standby = () => {
      ports.endConversation?.()
      clearTimeout(timeout)
      publish(waiting())
    }
    const listen = (seconds = 60) => {
      cancelAnnouncement()
      if (!wake) { phase('status.listening', seconds); return }
      clearTimeout(timeout)
      timeout = setTimeout(() => { if (current()) standby() }, seconds * 1000)
      publish({ key: 'status.listening' })
    }
    let checking = false
    async function checkWake(wav: Uint8Array): Promise<void> {
      // 待机时只接受短句，丢弃重叠输入和长段背景对话，不积压音频。
      if (checking || wav.length > 4 * 32000 + 44) return
      checking = true
      const revision = playback
      try {
        const text = await recognize(wav, AbortSignal.any([signal, AbortSignal.timeout(15_000)]))
        if (current() && revision === playback && state.key === 'status.waiting' && isWakePhrase(text, phrase)) listen(15)
      } catch {
        if (current()) stop(t('error.localRecognition'))
      } finally { checking = false }
    }
    // 唤醒词识别还未返回时就开始的声音，不能当成已唤醒后的提问。
    let startedWaiting = false
    const blocked = () => announcement !== 0 || Date.now() < tailUntil || state.key === 'status.answering'
    let discard = false
    const onset = () => {
      if (!current()) return
      discard = blocked()
      if (discard) return
      startedWaiting = wake && state.key === 'status.waiting'
      if (state.key === 'status.listening') listen()
    }
    async function segment(wav: Uint8Array): Promise<void> {
      if (!current() || blocked() || discard) return
      if (wake && state.key === 'status.waiting') { await checkWake(wav); return }
      if (startedWaiting) { startedWaiting = false; return }
      if (state.key !== 'status.listening') return
      try {
        phase('status.recognizing', 30)
        const text = (await recognize(wav, signal)).trim()
        if (!current()) return
        if (wake && isWakePhrase(text, phrase)) { listen(15); return }
        if ((wake || auto) && /^关闭唤醒[。！!]?$/u.test(text)) { preferWake(false); stop(); return }
        if (!wake && auto && /^(?:结束对话|退回待机|停止对话)[。！!]?$/u.test(text)) { finish(); return }
        if (wake && /^(?:结束对话|退回待机|停止对话)[。！!]?$/u.test(text)) { standby(); return }
        if (!text) { listen(); return }
        phase('status.thinking')
        const id = ++playback
        const queue = createReplyQueue(async (part, next) => {
          if (!current() || id !== playback) return
          silence()
          caption = part
          phase('status.answering')
          if (meters.size) {
            await ports.speaker.speak(part, (rms) => {
              if (!signal.aborted && id === playback) volume(rms)
            }, next)
          } else if (next) await ports.speaker.speak(part, undefined, next)
          else await ports.speaker.speak(part)
          if (id === playback && current()) volume(0)
        }, (error) => {
          if (current()) stop(error instanceof VoiceNotice ? error.message : t('status.playbackFailed'))
        })
        const reply = await ports.ask(text, signal, queue.preview)
        if (!current()) return
        const played = await queue.finish(reply)
        if (!current()) return
        if (!played) { stop(reply ? t('status.seeTextChat') : t('status.emptyReply')); return }
        if (current() && id === playback) {
          phase('status.preparingListen', 5)
          recover(() => { if (current()) listen() })
        }
      } catch (error) {
        if (current()) stop(error instanceof VoiceNotice ? error.message : t('status.conversationFailed'))
      }
    }
    phase('status.preparing', 30)
    try {
      if (wake) {
        if (!ports.prepareWake) throw new VoiceNotice(t('error.wakeUnavailable'))
        recognize = await ports.prepareWake(signal)
      } else await ports.prepare(signal)
      if (!current()) return
      const capture = ports.capture((wav) => { void segment(wav) }, onset, () => {
        if (current()) stop(t('status.microphoneDisconnected'))
      }, wake)
      microphone = capture
      if (Date.now() < tailUntil) { silence(); recover() }
      signal.addEventListener('abort', () => {
        if (state.key === 'status.answering') ports.speaker.cancel()
        void capture.stop().catch(() => {})
      }, { once: true })
      phase('status.openingMicrophone', 60)
      await capture.start()
      if (current()) {
        if (wake) standby()
        else listen()
      }
    } catch (error) {
      if (current()) stop(error instanceof VoiceNotice ? error.message : t('status.microphoneCheck'))
    }
  }
  return { stop: () => { stop() }, resumeWake,
    toggle: () => {
      if (active && state.key !== 'status.waiting') { finish(); return }
      if (active) stop()
      void start()
    },
    cancelAnnouncement,
    announce: (text) => {
      if (active && state.key !== 'status.waiting') return
      cancelAnnouncement()
      const id = ++playback
      announcement = id
      silence()
      void ports.speaker.speak(text, volume).catch(() => {}).finally(() => {
        if (announcement === id) { announcement = 0; volume(0); recover() }
      })
    },
    wakeEnabled: () => wakeEnabled,
    toggleWake: () => {
      preferWake(!wakeEnabled)
      if (wakeEnabled) { stop(); return }
      if (active) stop()
      void start(true)
    },
    caption: () => caption,
    onVolume: (listener) => { meters.add(listener); return () => { meters.delete(listener) } },
    subscribe: (notify) => { listeners.add(notify); return () => listeners.delete(notify) },
    getSnapshot: () => render(state),
    phase: () => state.key === undefined ? undefined : PHASES[state.key],
  }
}

/** 仅显式标记的本地提示可以显示在形象上。 */
export class VoiceNotice extends Error {}
