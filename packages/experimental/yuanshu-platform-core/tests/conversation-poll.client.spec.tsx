// @vitest-environment jsdom
/** 验证对话轮询调度的单飞防重、失败退避与页面可见性限流。 */
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useConversationPoll, type ConversationPollOptions, type ConversationPollResult } from '../src/client/modules/business-forms/conversation-poll.ts'

function Harness({ poll, pollKey, options }: {
  readonly poll: (signal: AbortSignal) => Promise<ConversationPollResult>
  readonly pollKey?: string | undefined
  readonly options: ConversationPollOptions
}) {
  useConversationPoll(poll, pollKey ?? 'session-a', options)
  return null
}

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' })
  document.dispatchEvent(new Event('visibilitychange'))
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
})

describe('useConversationPoll', () => {
  it('同一时刻只发送一个请求，完成后才按间隔调度下一次', async () => {
    vi.useFakeTimers()
    let resolveRequest: (() => void) | undefined
    const poll = vi.fn(() => new Promise<void>((resolve) => { resolveRequest = resolve }))
    const view = render(<Harness poll={poll} options={{ intervalMs: 1000 }} />)
    expect(poll).toHaveBeenCalledTimes(1)

    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(poll).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveRequest?.()
      await Promise.resolve()
      await Promise.resolve()
    })
    await act(async () => { await vi.advanceTimersByTimeAsync(999) })
    expect(poll).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    expect(poll).toHaveBeenCalledTimes(2)

    view.unmount()
  })

  it('失败后指数退避，成功后恢复正常间隔', async () => {
    vi.useFakeTimers()
    const poll = vi.fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('failure-1'))
      .mockRejectedValueOnce(new Error('failure-2'))
      .mockResolvedValue(undefined)
    render(<Harness poll={poll} options={{ intervalMs: 1000, maxBackoffMs: 8000 }} />)
    await flush()
    expect(poll).toHaveBeenCalledTimes(1)

    await act(async () => { await vi.advanceTimersByTimeAsync(1999) })
    expect(poll).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    await flush()
    expect(poll).toHaveBeenCalledTimes(2)

    await act(async () => { await vi.advanceTimersByTimeAsync(3999) })
    expect(poll).toHaveBeenCalledTimes(2)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    await flush()
    expect(poll).toHaveBeenCalledTimes(3)

    await act(async () => { await vi.advanceTimersByTimeAsync(999) })
    expect(poll).toHaveBeenCalledTimes(3)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    expect(poll).toHaveBeenCalledTimes(4)
  })

  it('页面隐藏时使用隐藏间隔，恢复可见后立即补一次请求', async () => {
    vi.useFakeTimers()
    const poll = vi.fn(async () => undefined)
    setHidden(true)
    render(<Harness poll={poll} options={{ intervalMs: 1000, hiddenIntervalMs: 30_000 }} />)
    await act(async () => { await vi.advanceTimersByTimeAsync(29_999) })
    expect(poll).toHaveBeenCalledTimes(0)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    await flush()
    expect(poll).toHaveBeenCalledTimes(1)

    await act(async () => { await vi.advanceTimersByTimeAsync(29_999) })
    expect(poll).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    await flush()
    expect(poll).toHaveBeenCalledTimes(2)

    setHidden(false)
    await flush()
    expect(poll).toHaveBeenCalledTimes(3)
    await act(async () => { await vi.advanceTimersByTimeAsync(999) })
    expect(poll).toHaveBeenCalledTimes(3)
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    expect(poll).toHaveBeenCalledTimes(4)
  })

  it('账号或会话失效时停止轮询，卸载时中止进行中的请求', async () => {
    vi.useFakeTimers()
    const poll = vi.fn(async () => false)
    const first = render(<Harness poll={poll} options={{ intervalMs: 1000 }} />)
    await flush()
    expect(poll).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(poll).toHaveBeenCalledTimes(1)

    let signal: AbortSignal | undefined
    const pending = vi.fn((nextSignal: AbortSignal) => {
      signal = nextSignal
      return new Promise<void>(() => {})
    })
    const second = render(<Harness poll={pending} pollKey="session-b" options={{ intervalMs: 1000 }} />)
    expect(pending).toHaveBeenCalledTimes(1)
    second.unmount()
    expect(signal?.aborted).toBe(true)
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(pending).toHaveBeenCalledTimes(1)
    first.unmount()
  })
})
