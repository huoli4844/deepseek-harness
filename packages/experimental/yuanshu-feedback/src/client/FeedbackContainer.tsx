/** 问题反馈容器：编排文件上传与反馈提交；不负责后台鉴权。 */
import { useCallback, useEffect, useState } from 'react'
import type { FeedbackT } from './feedback-locales.ts'
import { FeedbackForm } from './FeedbackForm.tsx'
import { isFeedbackFile } from './model.ts'
import { submitFeedback, uploadFeedbackFile } from './source.ts'

/** 渲染问题反馈表单并维护提交状态。 */
export function FeedbackContainer({ t, pageTitle, pagePath }: {
  readonly t: FeedbackT
  readonly pageTitle: string
  readonly pagePath: string
}) {
  const [content, setContent] = useState('')
  const [files, setFiles] = useState<readonly File[]>([])
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')
  const [previewUrls, setPreviewUrls] = useState<readonly string[]>([])
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)
  useEffect(() => {
    const urls = files.map(file => file.type.startsWith('image/') && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(file) : '')
    setPreviewUrls(urls)
    return () => { if (typeof URL.revokeObjectURL === 'function') urls.forEach((url) => { if (url) URL.revokeObjectURL(url) }) }
  }, [files])
  const addFiles = useCallback((selected: readonly File[]): void => {
    const next = [...files, ...selected]
    if (next.length > 10) { setMessage(t('feedback.tooMany')); return }
    if (next.some(file => !isFeedbackFile(file) || file.size > 50 * 1024 * 1024)) {
      setMessage(t('feedback.invalidFile')); return
    }
    setFiles(next)
    setMessage('')
  }, [files, t])
  const submit = async (): Promise<void> => {
    if (sending) return
    const description = content.trim()
    if (!description) { setMessage(t('feedback.required')); return }
    setSending(true)
    setMessage('')
    try {
      const attachments = []
      for (const file of files) attachments.push(await uploadFeedbackFile(file))
      await submitFeedback(description, attachments, pagePath, pageTitle)
      setContent('')
      setFiles([])
      setPreviewIndex(null)
      setMessage(t('feedback.success'))
    } catch (error) {
      console.warn('[yuanshu-feedback] submission failed', error)
      const reason = error instanceof Error ? error.message.trim() : ''
      setMessage(reason ? `${t('feedback.failed')} ${reason}` : t('feedback.failed'))
    } finally { setSending(false) }
  }
  const remove = useCallback((index: number) => {
    setPreviewIndex(null)
    setFiles(current => current.filter((_, i) => i !== index))
  }, [])
  const closePreview = useCallback(() => { setPreviewIndex(null) }, [])
  const send = useCallback(() => { void submit() }, [sending, content, files, pagePath, pageTitle, t])
  return <FeedbackForm t={t} pageTitle={pageTitle} content={content} files={files} previewUrls={previewUrls}
    previewIndex={previewIndex} sending={sending} message={message}
    onContent={setContent} onFiles={addFiles} onRemove={remove} onPreview={setPreviewIndex} onClosePreview={closePreview}
    onSubmit={send} />
}
