/** 等待本地识别器完成启动检查，不下载模型或申请麦克风。 */
import { VoiceNotice } from './controller.ts'

/** 宿主启动时识别器可能仍在注册，窗口隐藏后立即取消等待。 */
export async function waitForWakeModel<T extends { readonly preparation: { readonly phase: string } }>(
  read: () => Promise<T | undefined>, signal: AbortSignal,
) {
  for (let attempt = 0; attempt < 24; attempt++) {
    signal.throwIfAborted()
    const provider = await read().catch(() => undefined)
    const phase = provider?.preparation.phase
    signal.throwIfAborted()
    if (provider && (phase === 'ready' || phase === 'standby')) return provider
    if (phase === 'failed' || phase === 'cancelled' || (phase === 'unprepared' && attempt >= 4)) {
      throw new VoiceNotice('请先在「语音输入」下载并准备本地模型')
    }
    await new Promise<void>((resolve) => {
      const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve() }
      const timer = setTimeout(finish, 1000)
      signal.addEventListener('abort', finish, { once: true })
    })
  }
  throw new VoiceNotice('本地唤醒服务尚未就绪，请检查语音输入设置')
}
