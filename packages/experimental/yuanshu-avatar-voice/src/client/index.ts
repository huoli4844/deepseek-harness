/** 将语音端口接到当前员工的授权会话，不注册聊天面板和输入框。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-experimental-api-speech-to-text/remote'
import type {} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type {} from '@deepseek-ai/dsh-yuanshu-voice-runtime/client'
import { audioBase64 } from '@deepseek-ai/dsh-client-audio-runtime'
import { createVoice, VoiceNotice } from './controller.ts'
import { ask, voiceInstructionRule } from './session.ts'
import { browserProfile } from './voices.ts'
import { localWorkspace } from './wake.ts'
import { waitForWakeModel } from './wake-ready.ts'

/** 识别服务随语音输入插件动态启停。 */
export const inject = ['yuanshuAssistant', 'remote']

/** 播报失败按类型给出可操作的提示，具体实现留在 voice 服务内。 */
function speechNotice(error: unknown): VoiceNotice {
  const kind = typeof error === 'object' && error !== null && 'kind' in error ? error.kind : undefined
  return new VoiceNotice(kind === 'unavailable' ? '请安装或启用系统中文语音' : '无法播报，请检查系统中文语音')
}

/** 注册单个可释放的数字人语音通道。 */
export function apply(ctx: Context): void {
  ctx.inject(['uiConversation'], (scope) => { scope.uiConversation.userText.register(voiceInstructionRule) })
  ctx.inject(['remote.speech', 'voice'], (scope) => {
    const assistant = scope.yuanshuAssistant
    const runtime = scope.voice
    let avatar = 'female-pro'
    const speaker = {
      async speak(text: string, volume?: (rms: number) => void, next?: string) {
        try {
          await runtime.speak(text, {
            voice: { id: avatar, profile: browserProfile(avatar) },
            ...(volume ? { volume } : {}),
            ...(next ? { next } : {}),
          })
        } catch (error) { throw speechNotice(error) }
      },
      cancel: () => { runtime.cancelSpeech() },
    }
    let current: Awaited<ReturnType<typeof assistant.openSession>> | undefined
    let destination: ReturnType<NonNullable<typeof assistant.workspace>['capture']> | undefined
    const checkTarget = () => {
      if (destination && !destination.valid()) throw new VoiceNotice('对话已切换，请重新点击数字人')
    }
    const open = async (signal: AbortSignal) => {
      signal.throwIfAborted()
      try {
        checkTarget()
        const id = destination?.session ?? current?.sessionId
        const reference = id ? await assistant.openExisting(id) : await assistant.openSession('avatar-voice')
        signal.throwIfAborted()
        checkTarget()
        if (destination && reference.binding.session.getSnapshot().running) throw new VoiceNotice('当前对话正在回答，请稍后再试')
        current = reference
        return reference
      } catch (error) {
        signal.throwIfAborted()
        if (error instanceof VoiceNotice) throw error
        const detail = error instanceof Error ? error : undefined
        const status = detail && 'status' in detail ? detail.status : undefined
        const stage = detail && 'stage' in detail ? detail.stage : undefined
        if (stage === 'workspace') throw new VoiceNotice('请在设置的「数字人」中检查工作区')
        if (status === 401) throw new VoiceNotice('请重新登录工作台')
        if (status === 403) throw new VoiceNotice('请确认当前账号和租户权限')
        if (stage === 'identity') throw new VoiceNotice('员工身份验证失败，请重试')
        if (stage === 'bind') throw new VoiceNotice('语音会话绑定失败，请重试')
        throw new VoiceNotice('语音会话创建失败，请重试')
      }
    }
    const voice = createVoice({
      autoWake: {
        read() {
          try { return localWorkspace(new URL(window.location.href)) && localStorage.getItem('yuanshu-avatar-auto-wake') !== 'off' }
          catch { return false }
        },
        save(enabled) {
          try { localStorage.setItem('yuanshu-avatar-auto-wake', enabled ? 'on' : 'off') }
          catch { /* 存储受限时只在当前窗口生效。 */ }
        },
      },
      endConversation: () => { current = undefined; destination = undefined },
      speaker, guard: assistant.identityGuard, wakePhrase: assistant.wakePhrase,
      async prepareWake(signal) {
        if (!localWorkspace(new URL(window.location.href))) throw new VoiceNotice('请在本机工作台开启唤醒')
        if (!runtime.speechAvailable) throw new VoiceNotice('请检查系统语音播报设置')
        const local = await waitForWakeModel(async () => {
          const catalog = await scope.remote.speech.catalog()
          if (!catalog.ok || !catalog.value.supportsLocalOnly) return undefined
          return catalog.value.providers.find(item => item.id === 'sensevoice-local' && item.location === 'host-local')
        }, signal)
        return async (wav, lifetime) => {
          lifetime.throwIfAborted()
          const result = await scope.remote.speech.transcribe({ audioBase64: audioBase64(wav),
            providerId: local.id, localOnly: true, language: 'zh' }, lifetime)
          if (!result.ok) throw new VoiceNotice('本地识别失败，唤醒已关闭')
          return result.value.text
        }
      },
      async prepare(signal) {
        const store = assistant.workspace
        if (store && assistant.account) {
          const clicked = store.capture(signal)
          const account = await assistant.account(signal)
          signal.throwIfAborted()
          if (store.read(account).sendToCurrent === true) {
            if (!clicked.session) throw new VoiceNotice('请先在工作区打开一个对话')
            destination = clicked
            checkTarget()
          }
        }
        if (!runtime.speechAvailable) throw new VoiceNotice('请检查系统语音播报设置')
        const catalog = await scope.remote.speech.catalog()
        signal.throwIfAborted()
        if (!catalog.ok) throw new VoiceNotice('识别服务不可用')
        const selected = catalog.value.providers.find(item => item.id === catalog.value.selection.providerId)
        const phase = selected?.preparation.phase
        if (phase !== 'ready' && phase !== 'standby') throw new VoiceNotice('请先在语音输入中配置识别服务')
        await open(signal)
      },
      capture: (onSegment, onset, lost, wake) => runtime.listen({
        onSegment,
        onSpeechChange: (speaking) => { if (speaking) onset() },
        onError: lost,
        ...(wake ? { frameMs: 30, vad: { threshold: 0.02, onsetFrames: 2, silenceFrames: 20 } } : {}),
      }),
      async transcribe(wav, signal) {
        const result = await scope.remote.speech.transcribe({ audioBase64: audioBase64(wav) }, signal)
        if (!result.ok) throw new Error('识别失败')
        return result.value.text
      },
      async ask(text, signal, preview) {
        const reference = await open(signal)
        signal.throwIfAborted()
        checkTarget()
        return ask(reference, text, signal, preview)
      },
    })
    scope.effect(() => {
      const service = { ...voice, setAvatar: (id: string) => { avatar = id } }
      assistant.voice.set(service)
      window.addEventListener('pagehide', voice.stop)
      return () => {
        window.removeEventListener('pagehide', voice.stop)
        voice.stop()
        if (assistant.voice.getSnapshot() === service) assistant.voice.set(undefined)
      }
    })
  })
}
