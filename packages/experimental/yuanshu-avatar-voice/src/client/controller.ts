/** 管理一次连续对话，取消后丢弃在途结果，不操作输入框或浮窗。 */
import type { AvatarVoice } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { VoicePorts } from './model.ts'
import { createReplyQueue } from './reply-queue.ts'
import { isWakePhrase } from './wake.ts'

/** 点击、身份切换和卸载共用同一个释放路径。 */
export function createVoice(ports: VoicePorts): AvatarVoice {
  const listeners = new Set<() => void>()
  let state = ''
  let active: AbortController | undefined
  let wakeEnabled = false
  let auto = ports.autoWake?.read() ?? false
  let pendingLogin: ReturnType<typeof setTimeout> | undefined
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
  function publish(next: string): void {
    if (next !== '正在回答') { caption = ''; volume(0) }
    state = next
    for (const notify of listeners) notify()
  }
  function stop(message = ''): void {
    clearTimeout(pendingLogin)
    ports.endConversation?.()
    cancelAnnouncement()
    clearTimeout(timeout)
    const previous = active
    if (state === '正在回答') tailUntil = Date.now() + 900
    clearTimeout(recovery)
    microphone = undefined
    active = undefined
    wakeEnabled = false
    previous?.abort()
    publish(message)
  }
  function phase(label: string, seconds = 120): void {
    clearTimeout(timeout)
    timeout = setTimeout(() => { if (label === '聆听中') finish(); else stop('语音超时，点击重试') }, seconds * 1000)
    publish(label)
  }
  async function start(wake = false): Promise<void> {
    clearTimeout(pendingLogin)
    cancelAnnouncement()
    wakeEnabled = wake
    const lifetime = new AbortController()
    active = lifetime
    const { signal } = lifetime
    let phrase = wake ? ports.wakePhrase?.getSnapshot() ?? '你好，元枢' : ''
    const waiting = () => `待唤醒 · 说“${phrase}”`
    if (wake && ports.wakePhrase) {
      const store = ports.wakePhrase
      const unsubscribe = store.subscribe(() => {
        const standbyNow = state === waiting()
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
      if (!wake) { phase('聆听中', seconds); return }
      clearTimeout(timeout)
      timeout = setTimeout(() => { if (current()) standby() }, seconds * 1000)
      publish('聆听中')
    }
    let checking = false
    async function checkWake(wav: Uint8Array): Promise<void> {
      // 待机时只接受短句，丢弃重叠输入和长段背景对话，不积压音频。
      if (checking || wav.length > 4 * 32000 + 44) return
      checking = true
      const revision = playback
      try {
        const text = await recognize(wav, AbortSignal.any([signal, AbortSignal.timeout(15_000)]))
        if (current() && revision === playback && state === waiting() && isWakePhrase(text, phrase)) listen(15)
      } catch {
        if (current()) stop('本地识别失败，唤醒已关闭')
      } finally { checking = false }
    }
    // 唤醒词识别还未返回时就开始的声音，不能当成已唤醒后的提问。
    let startedWaiting = false
    const blocked = () => announcement !== 0 || Date.now() < tailUntil || state === '正在回答'
    let discard = false
    const onset = () => {
      if (!current()) return
      discard = blocked()
      if (discard) return
      startedWaiting = wake && state === waiting()
      if (state === '聆听中') listen()
    }
    async function segment(wav: Uint8Array): Promise<void> {
      if (!current() || blocked() || discard) return
      if (wake && state === waiting()) { await checkWake(wav); return }
      if (startedWaiting) { startedWaiting = false; return }
      if (state !== '聆听中') return
      try {
        phase('识别中', 30)
        const text = (await recognize(wav, signal)).trim()
        if (!current()) return
        if (wake && isWakePhrase(text, phrase)) { listen(15); return }
        if ((wake || auto) && /^关闭唤醒[。！!]?$/u.test(text)) { preferWake(false); stop(); return }
        if (!wake && auto && /^(?:结束对话|退回待机|停止对话)[。！!]?$/u.test(text)) { finish(); return }
        if (wake && /^(?:结束对话|退回待机|停止对话)[。！!]?$/u.test(text)) { standby(); return }
        if (!text) { listen(); return }
        phase('思考中')
        const id = ++playback
        const queue = createReplyQueue(async (part, next) => {
          if (!current() || id !== playback) return
          silence()
          caption = part
          phase('正在回答')
          if (meters.size) {
            await ports.speaker.speak(part, (rms) => {
              if (!signal.aborted && id === playback) volume(rms)
            }, next)
          } else if (next) await ports.speaker.speak(part, undefined, next)
          else await ports.speaker.speak(part)
          if (id === playback && current()) volume(0)
        }, (error) => { if (current()) stop(error instanceof VoiceNotice ? error.message : '语音播报失败，点击重试') })
        const reply = await ports.ask(text, signal, queue.preview)
        if (!current()) return
        const played = await queue.finish(reply)
        if (!current()) return
        if (!played) { stop(reply ? '请在文字问答中查看内容' : '未收到可播报的回答'); return }
        if (current() && id === playback) {
          phase('准备聆听', 5)
          recover(() => { if (current()) listen() })
        }
      } catch (error) {
        if (current()) stop(error instanceof VoiceNotice ? error.message : '语音对话失败，点击重试')
      }
    }
    phase('准备中', 30)
    try {
      if (wake) {
        if (!ports.prepareWake) throw new VoiceNotice('本地唤醒不可用')
        recognize = await ports.prepareWake(signal)
      } else await ports.prepare(signal)
      if (!current()) return
      const capture = ports.capture((wav) => { void segment(wav) }, onset, () => {
        if (current()) stop('麦克风已断开')
      }, wake)
      microphone = capture
      if (Date.now() < tailUntil) { silence(); recover() }
      signal.addEventListener('abort', () => {
        if (state === '正在回答') ports.speaker.cancel()
        void capture.stop().catch(() => {})
      }, { once: true })
      phase('正在开启麦克风', 60)
      await capture.start()
      if (current()) {
        if (wake) standby()
        else listen()
      }
    } catch (error) {
      if (current()) stop(error instanceof VoiceNotice ? error.message : '请检查麦克风和语音设置')
    }
  }
  return { stop: () => { stop() }, resumeWake,
    toggle: () => {
      if (active && !state.startsWith('待唤醒')) { finish(); return }
      if (active) stop()
      void start()
    },
    cancelAnnouncement,
    announce: (text) => {
      if (active && !state.startsWith('待唤醒')) return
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
    subscribe: (notify) => { listeners.add(notify); return () => listeners.delete(notify) }, getSnapshot: () => state }
}

/** 仅显式标记的本地提示可以显示在形象上。 */
export class VoiceNotice extends Error {}
