/** 模板列表与内联预览的纯展示；不访问网络、不发送对话、不编辑源文件。 */
import type { DoclibCollection, DoclibDocument } from '../model.ts'
import type { DoclibPreviewMode } from '../preview-viewmodel.ts'
import type { DocumentPreviewState } from '../use-document-preview.ts'
import { templateFileName, templateTree } from './viewmodel.ts'
import { TemplateTree } from './TemplateTree.tsx'
import css from './templates.module.css'

/** 左侧知识库与文件树；目录数据由容器从后台取得。 */
export function TemplateList({ collections, collectionId, draft, result, keyword, loading, error, selectedId, busy,
  onCollection, onDraft, onSearch, onSelect, onRetry }: {
  readonly collections: readonly DoclibCollection[]
  readonly collectionId: string
  readonly draft: string
  readonly result: { readonly documents: readonly DoclibDocument[]; readonly total: number } | undefined
  readonly keyword: string
  readonly loading: boolean
  readonly error: string
  readonly selectedId: string | undefined
  readonly busy: boolean
  readonly onCollection: (id: string) => void
  readonly onDraft: (value: string) => void
  readonly onSearch: () => void
  readonly onSelect: (document: DoclibDocument) => void
  readonly onRetry: () => void
}) {
  return <aside className={css.listPane} aria-label="公司体系文件">
    <label className={css.collection}>体系文件知识库
      <select aria-label="体系文件知识库" value={collectionId} disabled={busy || loading} onChange={(e) => { onCollection(e.target.value) }}>
        <option value="">请选择知识库</option>
        {collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    <form className={css.search} onSubmit={(event) => { event.preventDefault(); onSearch() }}>
      <input aria-label="搜索体系文件" value={draft} placeholder="搜索体系文件" disabled={busy || !collectionId}
        onChange={(event) => { onDraft(event.target.value) }} />
      <button type="submit" disabled={busy || !collectionId}>搜索</button>
    </form>
    {error && <div role="alert">{error}<button type="button" onClick={onRetry}>重试</button></div>}
    {!loading && !error && !collectionId && <p className={css.hint}>请选择公司的体系文件知识库。</p>}
    <div className={css.fileList}>
      {loading ? <p role="status">正在读取知识库文件…</p>
        : result?.documents.length === 0 ? <p className={css.hint}>暂无符合条件的文件</p>
          : result && <TemplateTree key={JSON.stringify([collectionId, keyword])} folder={templateTree(result.documents)}
            expandAll={keyword !== ''} selectedId={selectedId} busy={busy} onSelect={onSelect} />}
    </div>
    {result && <footer className={css.total}>共 {result.total} 份文件</footer>}
  </aside>
}

/** 只展示安全的图片、PDF 或文本；Office 字节已由现有预览模块转换。 */
export function TemplatePreview({ selected, document, mode, preview, error, busy, notice, onRetry, onStage }: {
  readonly selected: DoclibDocument | undefined
  readonly document: DoclibDocument | undefined
  readonly mode: DoclibPreviewMode | undefined
  readonly preview: DocumentPreviewState
  readonly error: string
  readonly busy: boolean
  readonly notice: string
  readonly onRetry: () => void
  readonly onStage: () => void
}) {
  return <section className={css.previewPane} aria-label="模板文件预览">
    <header className={css.previewHeader}>
      <span title={selected ? templateFileName(selected) : undefined}>{selected ? templateFileName(selected) : '模板文件预览'}</span>
      <button type="button" className={css.primary} disabled={!document?.fileId || busy} onClick={onStage}>
        {busy ? '正在加入对话…' : '根据此文件生成本项目文件'}
      </button>
    </header>
    {notice && <p role="status" className={css.notice}>{notice}</p>}
    <div className={css.previewBody}>
      {!selected ? <p className={css.hint}>选择左侧体系文件，在此预览模板内容。</p>
        : error ? <p role="alert">{error}<button type="button" onClick={onRetry}>重试</button></p>
          : !document || preview.status === 'loading' ? <p role="status">正在加载预览…</p>
            : preview.status === 'error' ? <p role="alert">预览暂不可用，可重试或将原文件加入对话。
              <button type="button" onClick={onRetry}>重试预览</button></p>
              : mode === 'image' && preview.url ? <img src={preview.url} alt={templateFileName(document)} />
                : (mode === 'pdf' || mode === 'office') && preview.url
                  ? <iframe src={preview.url} title="体系文件内容预览" />
                  : mode === 'text' ? <div className={css.textPreview}>
                    {preview.truncated && <p className={css.hint}>预览内容已截断，加入对话的是完整原文件。</p>}
                    <pre>{preview.text}</pre>
                  </div> : <p className={css.hint}>该格式暂不支持在线预览，仍可将原文件加入对话。</p>}
    </div>
  </section>
}
