/** 质量业务台账通用工作区：左侧可搜索分页列表，右侧详情字段、写操作入口与对象级质量助手。 */
import { useCallback, useMemo, useState } from 'react'
import { pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityRead } from './model.ts'
import type { QualityListItem } from './quality-workspace.ts'
import { qualityActionView, QUALITY_WRITE_LABELS, type QualityWriteKind } from './quality-write.ts'
import { QualityPagination } from './QualityPagination.tsx'
import css from './quality-center.module.css'

const DEFAULT_PROMPTS = ['这项记录的关键信息有哪些？', '生成这项记录的核对摘要'] as const

/** 将读取状态转换为用户可见的说明，不让权限拒绝冒充空数据。 */
function stateText(read: QualityRead | undefined): string {
  if (read?.state === 'denied') return '当前账号没有该业务数据的读取权限。'
  if (read?.state === 'failure') return '读取失败，请稍后重试；如持续失败请联系系统管理员。'
  if (read?.state === 'ready') return '暂无符合条件的记录。'
  return '正在加载质量记录…'
}

/** 渲染只读质量列表与选中对象详情；筛选、搜索和翻页在已读取的完整集合内完成，写入口由容器提供。 */
export function QualityDataWorkbench({ title, ariaLabel, read, items, note, assistantPrompts = DEFAULT_PROMPTS,
  writeKind, onAskAssistant, onRequestWrite }: {
  readonly title: string
  readonly ariaLabel: string
  readonly read: QualityRead | undefined
  readonly items: readonly QualityListItem[]
  readonly note: string
  readonly assistantPrompts?: readonly string[]
  readonly writeKind?: QualityWriteKind
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const state = read?.state ?? 'loading'
  const statusOptions = useMemo(() => {
    const seen = new Map<string, string>()
    for (const item of items) {
      if (item.statusValue && !seen.has(item.statusValue)) seen.set(item.statusValue, item.status)
    }
    return [...seen].map(([value, label]) => ({ value, label }))
  }, [items])
  const keyword = query.trim().toLowerCase()
  const visible = useMemo(() => items.filter(item => (status === '' || item.statusValue === status)
    && (keyword === '' || item.searchText.includes(keyword))), [items, status, keyword])
  const range = pageWindow(visible.length, page)
  const pageItems = visible.slice(range.start, range.end)
  const selected = pageItems.find(item => item.id === selectedId) ?? pageItems[0]
  const actionView = selected === undefined || writeKind === undefined ? undefined : qualityActionView(writeKind, selected.record)
  const writeAction = onRequestWrite === undefined ? undefined : actionView?.action
  const changePage = useCallback((next: number) => {
    setPage(next)
    setSelectedId('')
    setQuestion('')
  }, [])
  const ask = (prompt: string): void => {
    if (selected === undefined || onAskAssistant === undefined) return
    onAskAssistant(`请基于以下质量对象回答问题或生成核对摘要。\n${selected.promptContext}\n\n问题：${prompt}`)
  }
  return <div className={css.workbench}>
    <section className={css.listPanel} aria-label={ariaLabel}>
      <header className={css.listHeader}>
        <div><h2>{title}</h2><span>{state === 'ready' ? `共 ${items.length} 条` : state === 'loading' ? '正在读取…' : state === 'denied' ? '权限受限' : '读取失败'}</span></div>
      </header>
      <div className={css.tools}>
        {statusOptions.length > 1 && <select className={css.statusFilter} aria-label={`${title}状态筛选`} value={status}
          onChange={(event) => { setStatus(event.currentTarget.value); setPage(1); setSelectedId(''); setQuestion('') }}>
          <option value="">全部状态</option>
          {statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>}
        <input className={css.search} aria-label={`搜索${title}`} placeholder="搜索编号、状态、项目或关联对象…"
          value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); setSelectedId(''); setQuestion('') }} />
        <span className={css.matchCount}>{state === 'ready' ? `${visible.length} 条匹配` : ''}</span>
      </div>
      {state !== 'ready' ? <p className={css.listState} role={state === 'failure' || state === 'denied' ? 'alert' : 'status'}>{stateText(read)}</p>
        : visible.length === 0 ? <p className={css.listState} role="status">{stateText(read)}</p>
          : <div className={css.listRows}>
            {pageItems.map(item => <button type="button" key={item.id} className={css.listRow}
              aria-current={selected?.id === item.id ? 'true' : undefined}
              onClick={() => { setSelectedId(item.id); setQuestion('') }}>
              <span className={css.rowMain}>
                <span className={css.rowTitle}>{item.title}
                  {item.status !== '' && <span className={css.rowTag} data-tone={item.statusTone}>{item.status}</span>}
                </span>
                <span className={css.rowSummary}>{item.summary}</span>
                <span className={css.rowMeta}>{item.meta}</span>
              </span>
              {item.side !== undefined && <span className={css.rowSide}>{item.side}</span>}
            </button>)}
          </div>}
      {visible.length > 0 && <QualityPagination page={range.page} pageCount={range.pageCount}
        onPage={changePage} ariaLabel={`${ariaLabel}分页`} />}
    </section>
    <aside className={css.detailPanel} aria-label={`${ariaLabel}详情`}>
      {selected === undefined ? <p className={css.listState}>选择左侧记录查看字段与质量助手。</p> : <>
        <header className={css.detailHeader}>
          <div className={css.detailTitleRow}>
            <h2>{selected.title}</h2>
            {selected.status !== '' && <span className={css.rowTag} data-tone={selected.statusTone}>{selected.status}</span>}
          </div>
          <p className={css.detailMeta}>{title}</p>
        </header>
        <div className={css.detailBody}>
          {onRequestWrite !== undefined && writeKind !== undefined && <section className={css.writeActions} aria-label="可执行操作">
            {writeAction !== undefined && <button type="button" className={css.actionButton} data-primary="true"
              onClick={() => { onRequestWrite(writeAction) }}>{QUALITY_WRITE_LABELS[writeKind]}</button>}
            {actionView?.hint !== undefined && <p className={css.actionHint}>{actionView.hint}</p>}
          </section>}
          {selected.fields.length > 0 ? <dl className={css.fields}>{selected.fields.map(field =>
            <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
            : <p className={css.listState}>当前记录暂无更多可展示字段。</p>}
          <section className={css.detailMore} aria-label="更多信息与帮助">
            <p className={css.detailMoreTitle}>更多信息与帮助</p>
            <div className={css.detailMoreBody}>
              <p className={css.detailNote}>{note}</p>
              <section className={css.assistant} aria-label="质量助手">
                <header className={css.assistantHead}><strong>质量助手 · 已带入当前对象</strong><span>{title}</span></header>
                <div className={css.assistantPrompts}>
                  {assistantPrompts.map(prompt => <button type="button" key={prompt} className={css.assistantPrompt}
                    disabled={onAskAssistant === undefined} onClick={() => { ask(prompt) }}>{prompt}</button>)}
                </div>
                <form className={css.assistantForm} onSubmit={(event) => {
                  event.preventDefault()
                  const value = question.trim()
                  if (value === '' || onAskAssistant === undefined) return
                  ask(value)
                  setQuestion('')
                }}>
                  <input className={css.assistantInput} aria-label="质量助手提问" placeholder="向质量助手提问，或描述要核对的材料…"
                    value={question} disabled={onAskAssistant === undefined} onChange={(event) => { setQuestion(event.target.value) }} />
                  <button type="submit" className={css.assistantSend}
                    disabled={onAskAssistant === undefined || question.trim() === ''}>发送</button>
                </form>
                {onAskAssistant === undefined && <p className={css.assistantDisabled}>当前环境暂未启用质量助手，可先查看字段。</p>}
              </section>
            </div>
          </section>
        </div>
      </>}
    </aside>
  </div>
}
