/** 对话业务轮询调度：单飞防重、失败指数退避，并在页面隐藏时降低轮询频率。 */
import { useEffect, useRef } from 'react'

/** 单次轮询回调结果；返回 false 表示当前账号或会话已失效，停止后续轮询。 */
export type ConversationPollResult = boolean | void

/** 对话轮询配置。 */
export interface ConversationPollOptions {
  /** 页面可见时的正常轮询间隔。 */
  readonly intervalMs: number
  /** 页面隐藏时的轮询间隔，默认 30 秒。 */
  readonly hiddenIntervalMs?: number | undefined
  /** 失败退避上限，默认 30 秒。 */
  readonly maxBackoffMs?: number | undefined
  /** 首次轮询延迟，默认立即执行。 */
  readonly initialDelayMs?: number | undefined
  /** 是否启用轮询，默认启用。 */
  readonly enabled?: boolean | undefined
}

/**
 * 为对话业务挂载串行轮询：同一时刻只保留一个请求，失败后指数退避，隐藏时使用低频间隔。
 * @param poll - 单次轮询动作，信号会在卸载或依赖切换时中止。
 * @param key - 轮询上下文标识，变化时重新启动调度。
 * @param options - 间隔、退避、初始延迟与启停配置。
 */
export function useConversationPoll(
  poll: (signal: AbortSignal) => Promise<ConversationPollResult>,
  key: string,
  options: ConversationPollOptions,
): void {
  const callback = useRef(poll)
  callback.current = poll
  const {
    intervalMs,
    hiddenIntervalMs = 30_000,
    maxBackoffMs = 30_000,
    initialDelayMs = 0,
    enabled = true,
  } = options

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let running = false
    let stopped = false
    let failures = 0
    const isStopped = (): boolean => stopped || controller.signal.aborted
    const hidden = (): boolean => typeof document !== 'undefined' && document.hidden
    const nextDelay = (): number => {
      const base = hidden() ? Math.max(intervalMs, hiddenIntervalMs) : intervalMs
      if (failures === 0) return base
      const backoff = Math.max(base, Math.min(maxBackoffMs, intervalMs * 2 ** failures))
      return hidden() ? Math.max(hiddenIntervalMs, backoff) : backoff
    }
    const clear = (): void => {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
    }
    const run = async (): Promise<void> => {
      if (isStopped() || running) return
      running = true
      try {
        const result = await callback.current(controller.signal)
        if (isStopped()) return
        if (result === false) {
          stopped = true
          clear()
          return
        }
        failures = 0
        schedule(nextDelay())
      } catch {
        if (isStopped()) return
        failures += 1
        schedule(nextDelay())
      } finally {
        running = false
      }
    }
    const schedule = (delay: number): void => {
      clear()
      if (isStopped()) return
      timer = setTimeout(() => {
        timer = undefined
        void run()
      }, delay)
    }
    const onVisibility = (): void => {
      if (isStopped()) return
      clear()
      if (hidden()) {
        schedule(nextDelay())
        return
      }
      if (!running) void run()
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
    if (hidden()) schedule(Math.max(initialDelayMs, hiddenIntervalMs))
    else if (initialDelayMs > 0) schedule(initialDelayMs)
    else void run()
    return () => {
      stopped = true
      controller.abort()
      clear()
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [key, enabled, intervalMs, hiddenIntervalMs, maxBackoffMs, initialDelayMs])
}
