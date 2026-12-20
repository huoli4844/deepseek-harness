/** 等待本地识别器完成启动检查，不下载模型或申请麦克风。 */
import type { LocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { VoiceNotice } from './controller.ts'
import { defaultZhText } from './locales.ts'

/** 宿主启动时识别器可能仍在注册，窗口隐藏后立即取消等待。
 * @param read - 读取当前本地识别器准备状态的函数。
 * @param signal - 取消等待或窗口隐藏时中止。
 * @param t - 当前语言的翻译函数，缺省回退中文。
 * @returns 已就绪的本地识别器。
 */
export async function waitForWakeModel<T extends { readonly preparation: { readonly phase: string } }>(
  read: () => Promise<T | undefined>, signal: AbortSignal, t: LocaleText = defaultZhText,
) {
  for (let attempt = 0; attempt < 24; attempt++) {
    signal.throwIfAborted()
    const provider = await read().catch(() => undefined)
    const phase = provider?.preparation.phase
    signal.throwIfAborted()
    if (provider && (phase === 'ready' || phase === 'standby')) return provider
    if (phase === 'failed' || phase === 'cancelled' || (phase === 'unprepared' && attempt >= 4)) {
      throw new VoiceNotice(t('error.prepareLocalModel'))
    }
    await new Promise<void>((resolve) => {
      const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve() }
      const timer = setTimeout(finish, 1000)
      signal.addEventListener('abort', finish, { once: true })
    })
  }
  throw new VoiceNotice(t('error.wakeNotReady'))
}
