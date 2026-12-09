/** 模板文件只读入口；复用知识库授权代理，不写入、修改或删除源文件。 */
import type { DoclibDocument } from '../model.ts'
import { fetchDocumentDetail, fetchDocuments, fetchPreviewBlob } from '../source.ts'

/** 列表未提供文件标识时读取详情，并保留原有名称等可用元信息。 */
export async function resolveTemplateDocument(document: DoclibDocument, signal: AbortSignal): Promise<DoclibDocument> {
  const detail = await fetchDocumentDetail(document.id, signal)
  return { ...document, ...detail, id: detail.id || document.id, fileId: detail.fileId || document.fileId,
    originalName: detail.originalName || document.originalName,
    title: detail.title || document.title, mimeType: detail.mimeType || document.mimeType,
    directoryPath: detail.directoryPath || document.directoryPath }
}

/** 读取原始文件字节；Office 预览转换不会影响这里返回的原始附件。 */
export async function loadTemplateFile(document: DoclibDocument, signal: AbortSignal): Promise<File> {
  if (document.fileId === '') throw new Error('该文档未关联原始文件，请先在知识库中补充文件。')
  const blob = await fetchPreviewBlob(document.fileId, signal)
  return new File([blob], document.originalName || document.title || document.id, { type: document.mimeType || blob.type })
}

/** 逐页读取目录元数据，防止树只显示列表第一页。 */
export async function loadTemplateTree(collectionId: string, keyword: string, signal: AbortSignal) {
  const documents = new Map<string, DoclibDocument>()
  let page = 1
  let total = 0
  do {
    signal.throwIfAborted()
    const result = await fetchDocuments({ collectionId, keyword, page, pageSize: 100 }, signal)
    total = result.total
    const previous = documents.size
    for (const file of result.list) documents.set(file.id, file)
    if (documents.size >= total) break
    if (result.page !== page || documents.size === previous) throw new Error('文件目录未完整返回')
    page += 1
  } while (documents.size < total)
  return { documents: [...documents.values()], total }
}
