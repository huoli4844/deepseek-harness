/** 对话业务轮询调度：同一会话共享一个调度器，合并定时器、单飞防重、失败退避并在页面隐藏时限流。 */
import { useEffect, useRef } from 'react'

/** 单次轮询回调结果；返回 false 表示当前账号或会话已失效，停止后续轮询。 */
export type ConversationPollResult = boolean | void

/** 对话轮询配置。 */
export interface ConversationPollOptions {
  /** 稳定任务标识，同一会话内用于合并同一种轮询；省略时使用 default。 */
  readonly taskId?: string | undefined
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

interface PollSettings {
  readonly intervalMs: number
  readonly hiddenIntervalMs: number
  readonly maxBackoffMs: number
  readonly initialDelayMs: number
  readonly enabled: boolean
}

interface PollTask {
  readonly id: string
  poll: (signal: AbortSignal) => Promise<ConversationPollResult>
  options: PollSettings
  failures: number
  running: boolean
  stopped: boolean
  due: number
  abort?: AbortController | undefined
}

interface SessionScheduler {
  readonly tasks: Map<string, PollTask>
  timer?: ReturnType<typeof setTimeout> | undefined
  controller: AbortController
  readonly onVisibility: () => void
}

const schedulers = new Map<string, SessionScheduler>()

function now(): number {
  return Date.now()
}

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden
}

function normalized(options: ConversationPollOptions): PollSettings {
  return {
    intervalMs: options.intervalMs,
    hiddenIntervalMs: options.hiddenIntervalMs ?? 30_000,
    maxBackoffMs: options.maxBackoffMs ?? 30_000,
    initialDelayMs: options.initialDelayMs ?? 0,
    enabled: options.enabled ?? true,
  }
}

function nextDelay(task: PollTask): number {
  const hidden = isHidden()
  const base = hidden ? Math.max(task.options.intervalMs, task.options.hiddenIntervalMs) : task.options.intervalMs
  if (task.failures === 0) return base
  const backoff = Math.max(base, Math.min(task.options.maxBackoffMs, task.options.intervalMs * 2 ** task.failures))
  return hidden ? Math.max(task.options.hiddenIntervalMs, backoff) : backoff
}

function clearTimer(scheduler: SessionScheduler): void {
  if (scheduler.timer !== undefined) {
    clearTimeout(scheduler.timer)
    scheduler.timer = undefined
  }
}

function disposeScheduler(sessionKey: string, scheduler: SessionScheduler): void {
  clearTimer(scheduler)
  scheduler.controller.abort()
  for (const task of scheduler.tasks.values()) task.abort?.abort()
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', scheduler.onVisibility)
  if (schedulers.get(sessionKey) === scheduler) schedulers.delete(sessionKey)
}

function scheduleNext(sessionKey: string, scheduler: SessionScheduler): void {
  clearTimer(scheduler)
  const active = [...scheduler.tasks.values()].filter(task => !task.stopped)
  if (active.length === 0) {
    if (scheduler.tasks.size === 0) disposeScheduler(sessionKey, scheduler)
    return
  }
  if (active.some(task => task.running)) return
  const due = Math.min(...active.map(task => task.due))
  scheduler.timer = setTimeout(() => {
    scheduler.timer = undefined
    pump(sessionKey, scheduler)
  }, Math.max(0, due - now()))
}

function pump(sessionKey: string, scheduler: SessionScheduler): void {
  const active = [...scheduler.tasks.values()].filter(task => !task.stopped)
  if (active.length === 0) {
    if (scheduler.tasks.size === 0) disposeScheduler(sessionKey, scheduler)
    return
  }
  if (active.some(task => task.running)) return
  const due = active.filter(task => task.due <= now()).sort((left, right) => left.due - right.due)[0]
  if (due === undefined) {
    scheduleNext(sessionKey, scheduler)
    return
  }
  void runTask(sessionKey, scheduler, due)
}

async function runTask(sessionKey: string, scheduler: SessionScheduler, task: PollTask): Promise<void> {
  if (task.stopped || task.running) return
  task.running = true
  const abort = new AbortController()
  task.abort = abort
  const isStopped = (): boolean => task.stopped || scheduler.tasks.get(task.id) !== task
  try {
    const result = await task.poll(abort.signal)
    if (isStopped()) return
    if (result === false) {
      task.stopped = true
      scheduler.tasks.delete(task.id)
      return
    }
    task.failures = 0
    task.due = now() + nextDelay(task)
  } catch {
    if (isStopped()) return
    task.failures += 1
    task.due = now() + nextDelay(task)
  } finally {
    task.running = false
    task.abort = undefined
    if (scheduler.tasks.size > 0) {
      pump(sessionKey, scheduler)
      scheduleNext(sessionKey, scheduler)
    } else {
      disposeScheduler(sessionKey, scheduler)
    }
  }
}

function registerTask(sessionKey: string, taskId: string, poll: PollTask['poll'], options: ConversationPollOptions): () => void {
  const settings = normalized(options)
  if (!settings.enabled) return () => {}
  let scheduler = schedulers.get(sessionKey)
  if (scheduler === undefined) {
    const created: SessionScheduler = {
      tasks: new Map(),
      controller: new AbortController(),
      onVisibility: () => {
        const active = schedulers.get(sessionKey)
        if (active === undefined) return
        clearTimer(active)
        if (isHidden()) {
          for (const task of active.tasks.values()) task.due = now() + nextDelay(task)
          scheduleNext(sessionKey, active)
          return
        }
        for (const task of active.tasks.values()) {
          if (!task.running) task.due = Math.min(task.due, now())
        }
        pump(sessionKey, active)
      },
    }
    scheduler = created
    schedulers.set(sessionKey, created)
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', created.onVisibility)
  }
  const activeScheduler = scheduler
  const existing = activeScheduler.tasks.get(taskId)
  if (existing !== undefined) {
    existing.poll = poll
    existing.options = settings
    existing.stopped = false
    pump(sessionKey, activeScheduler)
    return () => { unregister(taskId, activeScheduler) }
  }
  const task: PollTask = {
    id: taskId, poll, options: settings, failures: 0, running: false, stopped: false,
    due: now() + (isHidden() ? Math.max(settings.initialDelayMs, settings.hiddenIntervalMs) : settings.initialDelayMs),
  }
  activeScheduler.tasks.set(taskId, task)
  pump(sessionKey, activeScheduler)
  return () => { unregister(taskId, activeScheduler) }
}

function unregister(taskId: string, scheduler: SessionScheduler): void {
  const task = scheduler.tasks.get(taskId)
  if (task === undefined) return
  task.stopped = true
  task.abort?.abort()
  scheduler.tasks.delete(taskId)
  if (scheduler.tasks.size === 0) {
    disposeScheduler([...schedulers.entries()].find(([, value]) => value === scheduler)?.[0] ?? '', scheduler)
  } else {
    scheduleNext([...schedulers.entries()].find(([, value]) => value === scheduler)?.[0] ?? '', scheduler)
  }
}

/**
 * 为对话业务注册共享轮询任务：同一会话共用一个调度器，单飞请求、失败退避，隐藏时降低频率。
 * @param poll - 单次轮询动作，信号会在卸载或依赖切换时中止。
 * @param key - 轮询会话标识，同会话任务共享调度与并发限制。
 * @param options - 任务标识、间隔、退避、初始延迟与启停配置。
 */
export function useConversationPoll(
  poll: (signal: AbortSignal) => Promise<ConversationPollResult>,
  key: string,
  options: ConversationPollOptions,
): void {
  const callback = useRef(poll)
  callback.current = poll
  const taskId = options.taskId ?? 'default'
  const { enabled = true, intervalMs, hiddenIntervalMs = 30_000, maxBackoffMs = 30_000, initialDelayMs = 0 } = options
  useEffect(() => {
    if (!enabled) return
    return registerTask(key, taskId, signal => callback.current(signal), {
      taskId, enabled, intervalMs, hiddenIntervalMs, maxBackoffMs, initialDelayMs,
    })
  }, [key, taskId, enabled, intervalMs, hiddenIntervalMs, maxBackoffMs, initialDelayMs])
}
