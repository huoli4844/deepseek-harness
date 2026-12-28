/** 资料库文件动作：远端文档与本地工作区条目另存到本地，不依赖 React。 */
import type { FileActions } from '@deepseek-ai/dsh-client-ui-file-actions/types'
import { fetchDocumentDetail, fetchPreviewBlob } from './source.ts'

/** 远端文档下载结果：已保存、已发起浏览器下载、取消或失败。 */
export type DownloadOutcome = 'saved' | 'downloaded' | 'cancelled' | 'failed'

/** 复制文本到剪贴板；浏览器未授权剪贴板时返回 false。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** 预览接口常返回通用二进制类型，不能据此改写用户可见的扩展名。 */
function usableMediaType(value: string): string {
  const type = value.replace(/;.*$/u, '').trim().toLowerCase()
  return type === '' || type === 'application/octet-stream' ? '' : value
}

/** 浏览器下载兜底：桌面端不可用时直接触发下载。 */
function browserDownload(blob: Blob, name: string): DownloadOutcome {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => { URL.revokeObjectURL(url) }, 30_000)
  return 'downloaded'
}

/** 待保存内容：桌面能力不可用时退回浏览器下载。 */
interface SaveSource {
  /** 桌面文件动作要求来源地址；内存内容留空。 */
  readonly url: string
  readonly name: string
  readonly mediaType: string
  readonly read: (signal: AbortSignal) => Promise<Blob>
}

/** 保存一份内容：优先弹出保存位置，桌面能力不可用时直接浏览器下载。 */
async function saveSource(fileActions: FileActions | undefined, source: SaveSource): Promise<DownloadOutcome> {
  if (fileActions !== undefined) {
    const result = await fileActions.save(source, fileActions.canSaveAs ? 'saveAs' : 'download')
    if (result.status === 'cancelled') return 'cancelled'
    return result.status === 'saved' ? 'saved' : 'downloaded'
  }
  return browserDownload(await source.read(AbortSignal.timeout(60_000)), source.name)
}

/**
 * 下载知识库文档：先取详情拿文件 ID，再由 fileActions 在桌面端弹出保存位置，
 * 桌面能力不可用时退回浏览器下载。
 */
export async function downloadDocument(
  fileActions: FileActions | undefined,
  documentId: string,
  fallbackName: string,
): Promise<DownloadOutcome> {
  try {
    const detail = await fetchDocumentDetail(documentId, AbortSignal.timeout(20_000))
    if (detail.fileId === '') return 'failed'
    const name = detail.originalName || fallbackName || detail.title
    const mediaType = usableMediaType(detail.mimeType)
    return await saveSource(fileActions, {
      url: '',
      name,
      mediaType,
      read: async (signal: AbortSignal) => {
        const blob = await fetchPreviewBlob(detail.fileId, signal)
        return mediaType === '' ? blob : new Blob([blob], { type: mediaType })
      },
    })
  } catch {
    return 'failed'
  }
}

/** 下载本地工作区条目：字节由宿主工作区路由提供，同样走另存为。 */
export async function downloadWorkspaceEntry(
  fileActions: FileActions | undefined,
  name: string,
  read: (signal: AbortSignal) => Promise<Blob>,
): Promise<DownloadOutcome> {
  try {
    return await saveSource(fileActions, { url: '', name, mediaType: 'application/octet-stream', read })
  } catch {
    return 'failed'
  }
}
