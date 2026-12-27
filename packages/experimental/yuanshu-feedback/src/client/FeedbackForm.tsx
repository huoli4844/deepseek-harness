/** 问题反馈展示层：仅渲染表单和状态；不执行网络请求。 */
import { useCallback } from 'react'
import type { ChangeEvent, ClipboardEvent } from 'react'
import { Button, IconPaperclipOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { FeedbackT } from './feedback-locales.ts'
import { FeedbackImagePreview } from './FeedbackImagePreview.tsx'
import css from './FeedbackForm.module.css'

/** 反馈表单的展示属性。 */
export interface FeedbackFormProps {
  readonly t: FeedbackT
  readonly pageTitle: string
  readonly content: string
  readonly files: readonly File[]
  readonly previewUrls: readonly string[]
  readonly previewIndex: number | null
  readonly sending: boolean
  readonly message: string
  readonly onContent: (value: string) => void
  readonly onFiles: (files: readonly File[]) => void
  readonly onRemove: (index: number) => void
  readonly onPreview: (index: number) => void
  readonly onClosePreview: () => void
  readonly onSubmit: () => void
}

/** 渲染问题描述、附件选择与提交操作。 */
export function FeedbackForm(props: FeedbackFormProps) {
  const { t, pageTitle, content, files, previewUrls, previewIndex, sending, message,
    onContent, onFiles, onRemove, onPreview, onClosePreview, onSubmit } = props
  const paste = (event: ClipboardEvent<HTMLDivElement>): void => {
    if (sending) return
    const images = Array.from(event.clipboardData.items)
      .filter(item => item.kind === 'file' && item.type.startsWith('image/'))
      .map(item => item.getAsFile())
      .filter((file): file is File => file !== null)
    if (images.length === 0) return
    event.preventDefault()
    onFiles(images)
  }
  return <div className={css.root} onPaste={paste}>
    <section className={css.card}>
      <div className={css.descriptionBox}>
        <label className={css.label} htmlFor="feedback-description">{t('feedback.description')}</label>
        <textarea id="feedback-description" className={css.textarea} value={content} disabled={sending}
          placeholder={t('feedback.placeholder')} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => { onContent(event.target.value) }} />
      </div>
      <div className={css.location}><span>{t('feedback.location')}</span><strong>{pageTitle}</strong></div>
      <div className={css.attachmentBox}>
        <div className={css.attachRow}>
          <label className={css.attachButton} htmlFor="feedback-files">
            <IconPaperclipOutlineRegular size={16} />{t('feedback.attachments')}
          </label>
          <input id="feedback-files" className={css.fileInput} type="file" accept="image/*,video/*,.log,.txt,.jsonl,.ndjson" multiple disabled={sending}
            onChange={(event: ChangeEvent<HTMLInputElement>) => { onFiles(Array.from(event.target.files ?? [])); event.target.value = '' }} />
        </div>
        <small className={css.hint}>{t('feedback.fileHint')}</small>
        {files.length > 0 && <ul className={css.files}>{files.map((file, index) =>
          <li key={`${file.name}-${index}`}>
            {previewUrls[index]
              ? <button className={css.imageButton} type="button" onClick={() => { onPreview(index) }}>
                <img src={previewUrls[index]} alt="" /><span>{file.name}</span>
              </button>
              : <span className={css.fileName}>{file.name}</span>}
            <RemoveAttachment index={index} disabled={sending} onRemove={onRemove} label={t('feedback.remove')} />
          </li>)}</ul>}
      </div>
      <div className={css.footer}>
        {message && <p role="status">{message}</p>}
        <Button variant="primary" disabled={sending} onClick={onSubmit}>
          {sending ? t('feedback.sending') : t('feedback.submit')}
        </Button>
      </div>
    </section>
    {previewIndex !== null && previewUrls[previewIndex] && files[previewIndex] &&
      <FeedbackImagePreview src={previewUrls[previewIndex]} name={files[previewIndex].name}
        t={t} onClose={onClosePreview} />}
  </div>
}

/** 附件删除按钮独立捕获索引，避免列表刷新时重复创建提交处理器。 */
function RemoveAttachment({ index, disabled, onRemove, label }: {
  readonly index: number
  readonly disabled: boolean
  readonly onRemove: (index: number) => void
  readonly label: string
}) {
  const remove = useCallback(() => { onRemove(index) }, [index, onRemove])
  return <Button size="sm" variant="ghost" disabled={disabled} onClick={remove}>{label}</Button>
}
