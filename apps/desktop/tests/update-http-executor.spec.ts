import { EventEmitter } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientRequest } from 'electron'
import { CancellationToken } from 'electron-updater'
import { ElectronHttpExecutor } from 'electron-updater/out/electronHttpExecutor.js'
import { encodeGiteeSplitUrl } from '../src/updates/gitee/provider.ts'
import { DesktopUpdateHttpExecutor } from '../src/updates/electron-updater/http-executor.ts'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

function fixture() {
  const request = Object.assign(new EventEmitter(), { abort: vi.fn(() => { request.emit('abort') }) })
  const reject = vi.fn()
  new DesktopUpdateHttpExecutor(1000).addErrorAndTimeoutHandlers(request as unknown as ClientRequest, reject)
  return { request, reject }
}

describe('Electron updater inactivity deadline', () => {
  it('aborts a request that never receives headers without waiting for a Node socket event', async () => {
    const { request, reject } = fixture()
    await vi.advanceTimersByTimeAsync(1000)
    expect(reject).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ code: 'ETIMEDOUT' }))
    expect(request.abort).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('refreshes the deadline on actual response bytes rather than timing out a long active download', async () => {
    const { request, reject } = fixture()
    const response = new EventEmitter()
    request.emit('response', response)
    for (let index = 0; index < 4; index++) {
      await vi.advanceTimersByTimeAsync(900)
      response.emit('data', Buffer.from('data'))
    }
    expect(reject).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(reject).toHaveBeenCalledOnce()
    expect(response.listenerCount('data')).toBe(0)
  })

  it.each(['abort', 'error'])('removes the deadline on request %s', async (event) => {
    const { request, reject } = fixture()
    request.emit(event, new Error('transport failure'))
    const count = reject.mock.calls.length
    await vi.advanceTimersByTimeAsync(10_000)
    expect(request.abort).not.toHaveBeenCalled()
    expect(reject).toHaveBeenCalledTimes(count)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps waiting for headers after Electron closes the request writable stream', async () => {
    const { request, reject } = fixture()
    request.emit('finish')
    request.emit('close')
    await vi.advanceTimersByTimeAsync(1000)
    expect(reject).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ code: 'ETIMEDOUT' }))
  })

  it('does not leave a deadline running while completed bytes undergo verification', async () => {
    const { request, reject } = fixture()
    const response = new EventEmitter()
    request.emit('response', response)
    response.emit('end')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(reject).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([0, 999, 1.5, NaN, 2_147_483_648])('rejects invalid inactivity configuration: %s', (value) => {
    expect(() => new DesktopUpdateHttpExecutor(value)).toThrow('idle timeout')
  })
})

describe('Gitee split download assembly', () => {
  it('downloads parts in order, concatenates them, reports overall progress, and removes temporary parts', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-split-download-'))
    const parts = new Map([
      ['https://gitee.com/org/app/releases/download/v1/app.zip.001', 'first-'],
      ['https://gitee.com/org/app/releases/download/v1/app.zip.002', 'second'],
    ])
    const spy = vi.spyOn(ElectronHttpExecutor.prototype, 'download').mockImplementation(async (url, destination, options) => {
      const body = parts.get(url.href)
      if (body === undefined) throw new Error(`unexpected part ${url.href}`)
      options.onProgress?.({ total: body.length, delta: body.length, transferred: body.length, percent: 100, bytesPerSecond: 100 })
      await writeFile(destination, body)
      return destination
    })
    try {
      const executor = new DesktopUpdateHttpExecutor(1000)
      const destination = join(root, 'app.zip')
      const progress: number[] = []
      const url = new URL(encodeGiteeSplitUrl('app.zip', [...parts.keys()]))
      await executor.download(url, destination, {
        cancellationToken: new CancellationToken(),
        onProgress: (value) => { progress.push(value.percent) },
      })
      expect(await readFile(destination, 'utf8')).toBe('first-second')
      expect(progress).toEqual([50, 100])
      await expect(readFile(`${destination}.part-1`)).rejects.toThrow()
      await expect(readFile(`${destination}.part-2`)).rejects.toThrow()
    } finally {
      spy.mockRestore()
      await rm(root, { recursive: true, force: true })
    }
  })
})
