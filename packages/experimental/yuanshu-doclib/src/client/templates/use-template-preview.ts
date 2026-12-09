/** 单个模板预览编排；切换时取消读取，复用现有 Office 转 PDF 能力并释放预览地址。 */
import { useEffect, useMemo, useState } from 'react'
import type { DoclibDocument } from '../model.ts'
import { previewExtension, previewMode } from '../preview-viewmodel.ts'
import { useDocumentPreview } from '../use-document-preview.ts'
import { loadTemplateFile, resolveTemplateDocument } from './source.ts'
import { templateFileName } from './viewmodel.ts'

/** 读取完整元数据和可预览字节；上传附件始终使用原始文件。 */
export function useTemplatePreview(selected: DoclibDocument | undefined) {
  const [detail, setDetail] = useState<DoclibDocument>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setDetail(undefined); setError('')
    if (!selected) return
    const controller = new AbortController()
    void resolveTemplateDocument(selected, controller.signal).then((document) => {
      if (!controller.signal.aborted) setDetail(document)
    }).catch(() => { if (!controller.signal.aborted) setError('无法读取模板详情，请核对权限后重试。') })
    return () => { controller.abort() }
  }, [selected, attempt])
  const current = detail?.id === selected?.id ? detail : undefined
  const request = useMemo(() => current === undefined ? undefined : {
    name: templateFileName(current), mimeType: current.mimeType,
    mode: previewMode(templateFileName(current), current.mimeType), extension: previewExtension(templateFileName(current)),
    load: (signal: AbortSignal) => loadTemplateFile(current, signal),
  }, [current])
  const preview = useDocumentPreview(request)
  return { document: current, error, preview, mode: request?.mode,
    retry: () => { setAttempt(value => value + 1) } }
}
