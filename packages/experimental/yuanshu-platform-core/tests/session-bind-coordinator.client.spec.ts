// @vitest-environment jsdom
/** 验证会话绑定协调器对并发请求只执行一次绑定，并共享成功或失败结果。 */
import { afterEach, expect, it, vi } from 'vitest'
import { configureSessionBinder, ensureSessionBound, resetSessionBindings } from '../src/client/modules/business-forms/session-bind-coordinator.ts'

afterEach(() => { resetSessionBindings() })

it('同一会话并发绑定只触发一次，所有等待请求共享结果', async () => {
  let resolve!: (value: string | undefined) => void
  const binder = vi.fn()
    .mockImplementationOnce(() => new Promise<string | undefined>((done) => { resolve = done }))
    .mockResolvedValueOnce(undefined)
  configureSessionBinder(binder)
  const first = ensureSessionBound('s1')
  const second = ensureSessionBound('s1')
  expect(binder).toHaveBeenCalledTimes(1)
  resolve('3:7')
  await expect(Promise.all([first, second])).resolves.toEqual(['3:7', '3:7'])
  await expect(ensureSessionBound('s1')).resolves.toBeUndefined()
  expect(binder).toHaveBeenCalledTimes(2)
})

it('绑定完成后清除进行中记录，后续失效可以重新绑定', async () => {
  const binder = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce('3:8')
  configureSessionBinder(binder)
  await expect(ensureSessionBound('s2')).resolves.toBeUndefined()
  await expect(ensureSessionBound('s2')).resolves.toBe('3:8')
  expect(binder).toHaveBeenCalledTimes(2)
})

it('调用方取消只结束本次等待，不取消共享绑定', async () => {
  let resolve!: (value: string | undefined) => void
  const binder = vi.fn(() => new Promise<string | undefined>((done) => { resolve = done }))
  configureSessionBinder(binder)
  const controller = new AbortController()
  const aborted = ensureSessionBound('s3', controller.signal)
  const shared = ensureSessionBound('s3')
  controller.abort()
  await expect(aborted).rejects.toMatchObject({ name: 'AbortError' })
  resolve('3:9')
  await expect(shared).resolves.toBe('3:9')
  expect(binder).toHaveBeenCalledTimes(1)
})
