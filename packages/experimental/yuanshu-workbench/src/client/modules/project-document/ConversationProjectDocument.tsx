/** 项目文件对话容器：轮询受控 A2UI、管理异步状态，字段校验交给纯函数与宿主。 */
/* oxlint-disable @stylistic/max-len */
import { useEffect, useRef, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { DocumentSelection } from '../../../business-forms/project-document.ts'
import type { DocumentOption, DocumentView } from '../../../business-forms/project-document-model.ts'
import { createCredentialGuard } from '../business-forms/source.ts'
import { documentAction, documentOptions, pendingDocument, previewDocument, releaseDocumentPreview, saveDocument, searchTemplates } from './source.ts'
import { documentControls, documentErrorKey } from './viewmodel.ts'
import { DocumentSelectionForm } from './DocumentSelectionForm.tsx'
import { DocumentEditor } from './DocumentEditor.tsx'

/** 原生和右侧对话共用，账号切换或会话卸载立即停止读取和关闭原账号内容。 */
export function ConversationProjectDocument({ session, t, fileActions }: {
  readonly session: string
  readonly t: WorkbenchT
  readonly fileActions?: unknown
}) {
  const [selection, setSelection] = useState<DocumentSelection | null>(null)
  const [job, setJob] = useState<DocumentView | null>(null)
  const [values, setValues] = useState<Readonly<Record<string, string>>>({})
  const [name, setName] = useState('')
  const [options, setOptions] = useState<readonly DocumentOption[]>([])
  const [templates, setTemplates] = useState<readonly DocumentOption[]>([])
  const [project, setProject] = useState(''), [collection, setCollection] = useState('')
  const [keyword, setKeyword] = useState(''), [template, setTemplate] = useState('')
  const [directory, setDirectory] = useState(''), [page, setPage] = useState(1), [total, setTotal] = useState(0)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const [preview, setPreview] = useState('')
  const inFlight = useRef(false), lifetime = useRef<AbortController>(undefined)
  const seen = useRef(''), dismissed = useRef('')
  const [sameAccount] = useState(createCredentialGuard)
  const acceptJob = (value: DocumentView) => {
    setJob(value); setValues(value.values); setName(value.fileName)
    setCollection(value.destination?.collection ?? ''); setDirectory(value.destination?.directory ?? '')
    setSelection(null)
  }
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    let timer: ReturnType<typeof setTimeout> | undefined
    const poll = async () => {
      if (!sameAccount()) { setJob(null); setSelection(null); return }
      try {
        if (!inFlight.current) {
          const data = await pendingDocument(session, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
          if (controller.signal.aborted || !sameAccount()) return
          if (data.job && data.job.id !== seen.current && data.job.id !== dismissed.current) {
            seen.current = data.job.id; acceptJob(data.job)
            const options = await documentOptions(session, controller.signal)
            if (sameAccount()) setOptions(options)
          } else if (!data.job && data.selection && data.selection.id !== seen.current) {
            seen.current = data.selection.id; setSelection(data.selection); setJob(null)
            setKeyword(data.selection.query); setOptions(data.selection.collections)
          }
        }
      } catch (failure) {
        if (!controller.signal.aborted && sameAccount() && seen.current) setError(t(documentErrorKey(failure)))
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => { void poll() }, document.hidden ? 30_000 : 3000)
      }
    }
    void poll()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [session, sameAccount, t])
  useEffect(() => () => { if (preview) releaseDocumentPreview(preview) }, [preview])

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (inFlight.current || !sameAccount()) return
    inFlight.current = true; setBusy(true); setError('')
    const signal = AbortSignal.any([lifetime.current?.signal ?? AbortSignal.timeout(90_000), AbortSignal.timeout(90_000)])
    try { await operation(signal) }
    catch (failure) { if (!lifetime.current?.signal.aborted && sameAccount()) setError(t(documentErrorKey(failure))) }
    finally { inFlight.current = false; if (!lifetime.current?.signal.aborted && sameAccount()) setBusy(false) }
  }
  const choose = (key: 'project' | 'collection' | 'keyword' | 'template', value: string) => {
    if (key === 'project') setProject(value)
    if (key === 'collection') { setCollection(value); setTemplate(''); setTemplates([]); setTotal(0); setPage(1) }
    if (key === 'keyword') setKeyword(value)
    if (key === 'template') setTemplate(value)
  }
  const search = (next: number) => {
    void run(async (signal) => {
      const data = await searchTemplates(session, collection, keyword, next, signal)
      if (!signal.aborted && sameAccount()) { setTemplates(data.templates); setPage(next); setTotal(data.total); setTemplate('') }
    })
  }
  const prepare = () => {
    void run(async (signal) => {
      const result = await documentAction(session, 'prepare', { document_id: template, project_code: project }, signal)
      if (result && !signal.aborted && sameAccount()) { seen.current = result.id; acceptJob(result) }
    })
  }
  const closeSelection = () => {
    void run(async (signal) => {
      await documentAction(session, 'cancel-selection', {}, signal)
      if (!signal.aborted && sameAccount()) setSelection(null)
    })
  }
  const change = (key: string, value: string) => {
    if (key === 'fileName') setName(value)
    else if (key === 'collection') setCollection(value)
    else if (key === 'directory') setDirectory(value)
    else setValues(prior => ({ ...prior, [key]: value }))
    setError(''); setNotice('')
  }
  const action = (action: 'generate' | 'save' | 'upload' | 'preview' | 'close') => {
    if (!job) return
    void run(async (signal) => {
      if (action === 'save') {
        const result = await saveDocument(session, job, fileActions)
        if (sameAccount() && result.status !== 'cancelled') setNotice(t(result.status === 'saved' ? 'projectDocument.saved' : 'projectDocument.requested') + (result.path ? `: ${result.path}` : ''))
        return
      }
      if (action === 'preview') {
        const url = await previewDocument(session, job.id, signal)
        if (!signal.aborted && sameAccount()) setPreview(url)
        else releaseDocumentPreview(url)
        return
      }
      if (action === 'close') {
        await documentAction(session, 'dismiss', { id: job.id, values, file_name: name }, signal)
        if (!signal.aborted && sameAccount()) { dismissed.current = job.id; setJob(null); setPreview('') }
        return
      }
      try {
        const result = await documentAction(session, action, { id: job.id, values, file_name: name, collection, directory }, signal)
        if (result && !signal.aborted && sameAccount()) { setJob(result); setPreview(''); setNotice('') }
      } catch (failure) {
        if (action === 'upload') {
          const data = await pendingDocument(session, signal)
          if (data.job?.id === job.id && sameAccount()) setJob(data.job)
        }
        throw failure
      }
    })
  }
  if (job) return <DocumentEditor job={job} values={values} name={name} collections={options} collection={collection} directory={directory}
    preview={preview} busy={busy} error={error} notice={notice} t={t} controls={documentControls(job, values, name)} change={change} action={action} />
  if (selection) return <DocumentSelectionForm selection={selection} templates={templates} project={project} collection={collection} keyword={keyword}
    template={template} page={page} total={total} busy={busy} error={error} t={t} change={choose} search={search} prepare={prepare} close={closeSelection} />
  return null
}
