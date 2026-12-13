/** 项目文件界面纯逻辑；错误文案与动作状态不依赖 React 或 I/O。 */
import { DocumentError, type DocumentView } from '../../../business-forms/project-document-model.ts'
import type { projectDocumentZh } from './project-document-locales.ts'

/** 仅暴露受控错误文案，不把原始响应或地址放到界面。 */
export function documentErrorKey(error: unknown): keyof typeof projectDocumentZh {
  const key = error instanceof DocumentError ? error.key : ''
  const known = ['access', 'missing', 'changed', 'markers', 'template', 'large', 'fileName', 'uncertain', 'preview', 'cache', 'project', 'locked'] as const
  const match = known.find(value => value === key)
  return match ? `projectDocument.error.${match}` : 'projectDocument.error'
}

/** 修改任何字段或文件名后必须重新生成，避免上传旧内容。 */
export function documentControls(job: DocumentView, values: Readonly<Record<string, string>>, fileName: string) {
  const dirty = fileName !== job.fileName || job.template.slots.some(slot => (values[slot.key] ?? '') !== (job.values[slot.key] ?? ''))
  const locked = Boolean(job.fileId) || ['uploading', 'uploaded', 'uncertain'].includes(job.stage)
  return { dirty, locked, canGenerate: !locked && job.template.slots.every(slot => Boolean(values[slot.key]?.trim())),
    canUseFile: !dirty && job.stage !== 'editing',
    canUpload: !dirty && (job.stage === 'generated' || job.stage === 'failed') }
}
