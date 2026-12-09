/** 项目文档模板容器；编排只读知识库列表、预览与草稿暂存，不自动发送或修改文件。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { DoclibCollection, DoclibDocument } from '../model.ts'
import { fetchCollections } from '../source.ts'
import type { StageTemplateDraft, TemplateProject } from './model.ts'
import { loadTemplateFile, loadTemplateTree } from './source.ts'
import { preferredTemplateCollection, projectTemplatePrompt } from './viewmodel.ts'
import { useTemplatePreview } from './use-template-preview.ts'
import { TemplateList, TemplatePreview } from './TemplateScreens.tsx'
import { TemplateDivider } from './TemplateDivider.tsx'
import css from './templates.module.css'

/** 左侧公司体系文件、右侧原文预览；动作只准备当前项目的对话草稿。 */
export function ProjectTemplateBrowser({ project, onStageDraft }: {
  readonly project: TemplateProject
  readonly onStageDraft: StageTemplateDraft | undefined
}) {
  const [collections, setCollections] = useState<readonly DoclibCollection[]>([])
  const [collectionId, setCollectionId] = useState('')
  const [draft, setDraft] = useState('')
  const [keyword, setKeyword] = useState('')
  const [percent, setPercent] = useState(30)
  const [result, setResult] = useState<Awaited<ReturnType<typeof loadTemplateTree>>>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [collectionError, setCollectionError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<DoclibDocument>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const pending = useRef<AbortController>(undefined)
  const detail = useTemplatePreview(selected)
  useEffect(() => {
    const controller = new AbortController()
    setCollectionError('')
    void fetchCollections(controller.signal).then((list) => {
      if (controller.signal.aborted) return
      setCollections(list)
      setCollectionId(current => list.some(item => item.id === current) ? current : preferredTemplateCollection(list))
      if (!list.length) setCollectionError('当前账号没有可访问的知识库。')
    }).catch(() => { if (!controller.signal.aborted) setCollectionError('知识库加载失败，请核对登录状态和访问权限。') })
    return () => { controller.abort() }
  }, [attempt])
  useEffect(() => {
    setResult(undefined); setSelected(undefined); setError(''); setNotice('')
    if (!collectionId) { setLoading(false); return }
    setLoading(true)
    const controller = new AbortController()
    void loadTemplateTree(collectionId, keyword, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult(data)
    }).catch(() => { if (!controller.signal.aborted) setError('文件列表加载失败，请稍后重试或核对权限。') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => { controller.abort() }
  }, [collectionId, keyword, attempt])
  useEffect(() => () => { pending.current?.abort() }, [])
  const retry = useCallback(() => { setAttempt(value => value + 1) }, [])
  const search = useCallback(() => { if (!pending.current) setKeyword(draft.trim()) }, [draft])
  const changeCollection = useCallback((id: string) => { setCollectionId(id); setSelected(undefined) }, [])
  const select = useCallback((document: DoclibDocument) => { setSelected(document); setNotice('') }, [])
  const retryPreview = useCallback(() => { detail.retry() }, [detail])
  const stage = useCallback(() => {
    const document = detail.document
    if (!document || pending.current) return
    if (!onStageDraft) { setNotice('对话暂不可用，请打开智能问答后重试。'); return }
    const controller = new AbortController()
    const cancelled = () => controller.signal.aborted
    pending.current = controller
    setBusy(true); setNotice('')
    void (async () => {
      try {
        const file = await loadTemplateFile(document, controller.signal)
        if (cancelled()) return
        const prompt = projectTemplatePrompt(project, document, collections.find(item => item.id === collectionId)?.name ?? '')
        await onStageDraft(file, prompt, controller.signal)
        if (!cancelled()) setNotice('模板和项目提示语已加入对话输入框，请核对后点击发送。')
      } catch (cause) {
        if (!controller.signal.aborted) setNotice(cause instanceof Error ? cause.message : '加入对话失败，请重试。')
      } finally {
        if (!controller.signal.aborted) setBusy(false)
        if (pending.current === controller) pending.current = undefined
      }
    })()
  }, [detail.document, onStageDraft, project, collections, collectionId])
  const layout: CSSProperties & { readonly '--template-directory-share': string } = { '--template-directory-share': `${percent}%` }
  return <div className={css.browser} style={layout}>
    <TemplateList collections={collections} collectionId={collectionId} draft={draft} result={result} keyword={keyword} loading={loading}
      error={collectionError || error} selectedId={selected?.id} busy={busy} onCollection={changeCollection}
      onDraft={setDraft} onSearch={search} onSelect={select} onRetry={retry} />
    <TemplateDivider percent={percent} resize={setPercent} />
    <TemplatePreview selected={selected} document={detail.document} mode={detail.mode} preview={detail.preview}
      error={detail.error} busy={busy} notice={notice} onRetry={retryPreview} onStage={stage} />
  </div>
}
