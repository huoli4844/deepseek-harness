/** 监听工作区目录变化；只发出失效通知，不读取文件或凭据。 */
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceFileWatchFrame } from '@deepseek-ai/dsh-api-workspace-files/types'
import type { WorkspaceFilesRemote } from '../workspace-source.ts'

/**
 * 订阅单个目录的直接子项变化，取消时关闭远端流。
 * @param remote - 工作区文件服务。
 * @param sessionId - 授权访问目录的会话。
 * @param path - 本机目录的绝对路径。
 * @param signal - 停止监听的信号。
 * @param changed - 目录变化时通知调用方重新扫描。
 * @param failed - 订阅失败或意外结束时的回调。
 */
export function watchOutputDirectory(
  remote: WorkspaceFilesRemote,
  sessionId: string,
  path: string,
  signal: AbortSignal,
  changed: () => void,
  failed: (error: unknown) => void,
): void {
  const stream = remote.$stream<WorkspaceFileWatchFrame>({
    name: `workspace files ${sessionId} ${path}`,
    open: lifetime => remote.workspaceFiles.changes(sessionId as SessionId, { path }, lifetime),
    ended: () => new Error(`workspace watch ended: ${path}`),
  })
  const cancel = () => { void stream.dispose() }
  signal.addEventListener('abort', cancel, { once: true })
  void (async () => {
    let failedAlready = false
    try {
      for await (const item of stream) {
        if (signal.aborted) break
        if (item.value.kind === 'ready') item.accept()
        else changed()
      }
    } catch (error) {
      if (!signal.aborted) { failedAlready = true; failed(error) }
    } finally {
      if (!signal.aborted && !failedAlready) failed(new Error(`workspace watch ended: ${path}`))
      signal.removeEventListener('abort', cancel)
      await stream.dispose()
    }
  })()
}
