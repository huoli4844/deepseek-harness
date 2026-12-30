/* jscpd:ignore-start */
/** 业务台账通用工作区：左侧可搜索分页列表，右侧详情字段、对象级助手与可确认写操作入口。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from './ListPagination.tsx'
import css from './record-workbench.module.css'

/** 台账中单条记录的只读投影；字段与提示上下文由业务视图模型提供。 */
export interface RecordWorkbenchItem {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly statusValue: string
  readonly statusTone: 'accent' | 'warn' | 'ok' | 'neutral'
  readonly summary: string
  readonly meta: string
  readonly side?: string
  readonly fields: readonly { readonly label: string; readonly value: string }[]
  readonly searchText: string
  readonly promptContext: string
}

/** 详情区可执行动作；按钮只触发回调，请求与确认由容器处理。 */
export interface RecordWorkbenchAction {
  readonly label: string
  readonly onClick: () => void
  readonly primary?: boolean
  readonly disabled?: boolean
  readonly title?: string | undefined
}

/** 当前数据来源状态；受限和失败不伪装成空集合。 */
export interface RecordWorkbenchRead {
  readonly state: 'ready' | 'loading' | 'denied' | 'failure'
}

const DEFAULT_PROMPTS = ['这项记录的关键信息有哪些？', '生成这项记录的核对摘要'] as const

function stateText(read: RecordWorkbenchRead | undefined): string {
  if (read?.state === 'denied') return '当前账号没有该业务数据的读取权限。'
  if (read?.state === 'failure') return '读取失败，请稍后重试或联系管理员核对系统状态。'
  return '正在加载业务记录…'
}

/** 渲染台账列表、筛选、分页与详情；初始搜索和状态用于从待办或分析下钻定位记录。 */
export function RecordWorkbench({ title, ariaLabel, read, items, note, assistantName = '业务助手', assistantPrompts = DEFAULT_PROMPTS, onAskAssistant, actionsFor, toolbarActions, searchPlaceholder, initialQuery, initialStatus, initialStatusLabel }: {
  readonly title: string
  readonly ariaLabel: string
  readonly read: RecordWorkbenchRead | undefined
  readonly items: readonly RecordWorkbenchItem[]
  readonly note: string
  readonly assistantName?: string
  readonly assistantPrompts?: readonly string[]
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly actionsFor?: (item: RecordWorkbenchItem) => {
    readonly actions: readonly RecordWorkbenchAction[]
    readonly hint?: string | undefined
  } | undefined
  readonly toolbarActions?: readonly RecordWorkbenchAction[]
  readonly searchPlaceholder?: string
  /** 下钻定位时的初始关键词，配合组件重建生效。 */
  readonly initialQuery?: string | undefined
  /** 下钻定位时的初始状态原值。 */
  readonly initialStatus?: string | undefined
  /** 初始状态尚无匹配记录时用于展示状态名称。 */
  readonly initialStatusLabel?: string | undefined
}) {
  const [query, setQuery] = useState(initialQuery ?? '')
  const [status, setStatus] = useState(initialStatus ?? '')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const state = read?.state ?? 'loading'
  const statusOptions = useMemo(() => {
    const seen = new Map<string, string>()
    for (const item of items) {
      if (item.statusValue !== '' && !seen.has(item.statusValue)) seen.set(item.statusValue, item.status)
    }
    if (initialStatus !== undefined && initialStatus !== '' && !seen.has(initialStatus)) {
      seen.set(initialStatus, initialStatusLabel ?? initialStatus)
    }
    return [...seen].map(([value, label]) => ({ value, label }))
  }, [items, initialStatus, initialStatusLabel])
  const keyword = query.trim().toLowerCase()
  const visible = useMemo(() => items.filter(item => (status === '' || item.statusValue === status)
    && (keyword === '' || item.searchText.includes(keyword))), [items, status, keyword])
  const range = pageWindow(visible.length, page)
  const pageItems = visible.slice(range.start, range.end)
  const selected = pageItems.find(item => item.id === selectedId) ?? pageItems[0]
  const resetSelection = (): void => { setSelectedId(''); setQuestion('') }
  const changePage = useCallback((next: number) => { setPage(next); resetSelection() }, [])
  const ask = (prompt: string): void => {
    if (selected === undefined || onAskAssistant === undefined) return
    onAskAssistant(`请基于以下业务对象回答问题或生成核对摘要。\n${selected.promptContext}\n\n问题：${prompt}`)
  }
  const detailActions = selected === undefined ? undefined : actionsFor?.(selected)
  return <div className={css.workbench}>
    <section className={css.listPanel} aria-label={ariaLabel}>
      <header className={css.listHeader}>
        <div><h2>{title}</h2><span>{state === 'ready' ? `共 ${items.length} 条` : state === 'loading' ? '正在读取…' : state === 'denied' ? '权限受限' : '读取失败'}</span></div>
        {toolbarActions !== undefined && toolbarActions.length > 0 && <div className={css.toolbarActions}>
          {toolbarActions.map(action => <button type="button" key={action.label} className={css.actionButton}
            data-primary={action.primary === true ? 'true' : undefined} disabled={action.disabled === true} title={action.title}
            onClick={action.onClick}>{action.label}</button>)}
        </div>}
      </header>
      <div className={css.tools}>
        {statusOptions.length > 0 && <select className={css.statusFilter} aria-label={`${title}状态筛选`} value={status}
          onChange={(event) => { setStatus(event.currentTarget.value); setPage(1); resetSelection() }}>
          <option value="">全部状态</option>
          {statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>}
        <input className={css.search} aria-label={`搜索${title}`} placeholder={searchPlaceholder ?? '搜索编号、名称、状态或关联对象…'}
          value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); resetSelection() }} />
        <span className={css.matchCount}>{state === 'ready' ? `${visible.length} 条匹配` : ''}</span>
      </div>
      {state !== 'ready' ? <p className={css.listState} role={state === 'failure' || state === 'denied' ? 'alert' : 'status'}>{stateText(read)}</p>
        : visible.length === 0 ? <p className={css.listState} role="status">
          {items.length === 0 ? `暂无${title}记录。` : '没有符合当前搜索或筛选条件的记录，可尝试清空搜索或切换状态。'}</p>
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
      {visible.length > 0 && <ListPagination page={range.page} pageCount={range.pageCount}
        onPage={changePage} ariaLabel={`${ariaLabel}分页`} />}
    </section>
    <aside className={css.detailPanel} aria-label={`${ariaLabel}详情`}>
      {selected === undefined ? <p className={css.listState}>选择左侧记录查看字段与{assistantName}。</p> : <>
        <header className={css.detailHeader}>
          <div className={css.detailTitleRow}>
            <h2>{selected.title}</h2>
            {selected.status !== '' && <span className={css.rowTag} data-tone={selected.statusTone}>{selected.status}</span>}
          </div>
          <p className={css.detailMeta}>{title}</p>
        </header>
        <div className={css.detailBody}>
          {selected.fields.length > 0 ? <dl className={css.fields}>{selected.fields.map(field =>
            <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
            : <p className={css.listState}>当前记录暂无更多可展示字段。</p>}
          {detailActions !== undefined && (detailActions.actions.length > 0 || detailActions.hint !== undefined) && <section className={css.writeActions} aria-label="可执行操作">
            {detailActions.actions.map(action => <button type="button" key={action.label} className={css.actionButton}
              data-primary={action.primary === true ? 'true' : undefined} disabled={action.disabled === true} title={action.title}
              onClick={action.onClick}>{action.label}</button>)}
            {detailActions.hint !== undefined && <p className={css.actionHint}>{detailActions.hint}</p>}
          </section>}
          <section className={css.detailMore} aria-label="更多信息与帮助">
            <p className={css.detailMoreTitle}>更多信息与帮助</p>
            <div className={css.detailMoreBody}>
              <p className={css.detailNote}>{note}</p>
              <section className={css.assistant} aria-label={assistantName}>
                <header className={css.assistantHead}><strong>{assistantName} · 已带入当前对象</strong><span>{title}</span></header>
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
                  <input className={css.assistantInput} aria-label={`${assistantName}提问`} placeholder={`向${assistantName}提问，或描述要核对的材料…`}
                    value={question} disabled={onAskAssistant === undefined} onChange={(event) => { setQuestion(event.target.value) }} />
                  <button type="submit" className={css.assistantSend}
                    disabled={onAskAssistant === undefined || question.trim() === ''}>发送</button>
                </form>
                {onAskAssistant === undefined && <p className={css.assistantDisabled}>当前环境未连接{assistantName}，可先查看字段。</p>}
              </section>
            </div>
          </section>
        </div>
      </>}
    </aside>
  </div>
}
/* jscpd:ignore-end */
