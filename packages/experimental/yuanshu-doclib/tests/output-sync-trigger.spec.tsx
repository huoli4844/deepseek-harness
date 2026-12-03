// @vitest-environment jsdom
/** 验证文件同步只由初次核对和目录变化触发；测试不依赖真实网盘。 */
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { WorkspaceFilesRemote } from '../src/client/workspace-source.ts'

const sync = vi.hoisted(() => vi.fn(async (
  _remote: unknown, _workspace: unknown, _signal: unknown, watch?: (path: string) => void,
) => { watch?.('/work'); return 0 }))
const observe = vi.hoisted(() => vi.fn((
  _remote: unknown, _session: unknown, _path: unknown, _signal: unknown,
  changed: () => void, failed: (error: unknown) => void,
) => { callbacks = { changed, failed } }))
let callbacks: { changed: () => void; failed: (error: unknown) => void } | undefined
vi.mock('../src/client/drive/sync.ts', () => ({ syncWorkspaceOutputs: sync }))
vi.mock('../src/client/drive/watch.ts', () => ({ watchOutputDirectory: observe }))
import { useOutputSync } from '../src/client/drive/use-output-sync.ts'

const remote = {} as WorkspaceFilesRemote
function Mount() {
  useOutputSync(remote, '/work', 'session-1')
  return null
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
  sync.mockClear()
  observe.mockClear()
  callbacks = undefined
})

it('静止时不扫描，连续变更合并为一次同步', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  vi.useFakeTimers()
  render(<Mount />)
  await act(async () => { await Promise.resolve() })
  expect(sync).toHaveBeenCalledTimes(1)
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
  expect(sync).toHaveBeenCalledTimes(1)
  act(() => { callbacks?.changed(); callbacks?.changed() })
  await act(async () => { await vi.advanceTimersByTimeAsync(700) })
  expect(sync).toHaveBeenCalledTimes(2)
})

it('目录监听断开后在窗口重新聚焦时重建并核对文件', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  render(<Mount />)
  await act(async () => { await Promise.resolve() })
  act(() => { callbacks?.failed(new Error('disconnected')) })
  await act(async () => { window.dispatchEvent(new Event('focus')); await Promise.resolve() })
  expect(sync).toHaveBeenCalledTimes(2)
  expect(observe).toHaveBeenCalledTimes(2)
})
