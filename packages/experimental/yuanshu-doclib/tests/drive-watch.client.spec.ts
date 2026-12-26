/** 文件监听收到变化时通知同步任务，并在工作区切换时关闭流。 */
import { expect, it, vi } from 'vitest'
import type { WorkspaceFilesRemote } from '../src/client/workspace-source.ts'
import { watchOutputDirectory } from '../src/client/drive/watch.ts'

it('ready 帧先确认，change 帧触发同步，取消时释放流', async () => {
  const accepted = vi.fn()
  const disposed = vi.fn(async () => {})
  const changed = vi.fn()
  const failed = vi.fn()
  const stream = {
    dispose: disposed,
    async *[Symbol.asyncIterator]() {
      yield { value: { kind: 'ready' }, accept: accepted }
      yield { value: { kind: 'change' }, accept: accepted }
      await new Promise<void>((resolve) => { release = resolve })
    },
  }
  let release: () => void = () => {}
  const open = vi.fn()
  const remote = { $stream: vi.fn(() => stream), workspaceFiles: { changes: open } } as unknown as WorkspaceFilesRemote
  const controller = new AbortController()
  watchOutputDirectory(remote, 's1', '/work/outputs', controller.signal, changed, failed)
  vi.mocked(remote.$stream).mock.calls[0]![0].open(controller.signal)
  expect(open).toHaveBeenCalledWith('s1', { path: '/work/outputs' }, controller.signal)
  await vi.waitFor(() => { expect(changed).toHaveBeenCalledOnce() })
  expect(accepted).toHaveBeenCalledOnce()
  controller.abort()
  release()
  await vi.waitFor(() => { expect(disposed).toHaveBeenCalled() })
  expect(failed).not.toHaveBeenCalled()
})

it('监听流意外结束时通知调用方恢复监听', async () => {
  const failed = vi.fn()
  const stream = {
    dispose: vi.fn(async () => {}),
    async *[Symbol.asyncIterator]() { yield { value: { kind: 'ready' }, accept: vi.fn() } },
  }
  const remote = { $stream: vi.fn(() => stream), workspaceFiles: { changes: vi.fn() } } as unknown as WorkspaceFilesRemote
  watchOutputDirectory(remote, 's1', '/work', new AbortController().signal, vi.fn(), failed)
  await vi.waitFor(() => { expect(failed).toHaveBeenCalledOnce() })
})
