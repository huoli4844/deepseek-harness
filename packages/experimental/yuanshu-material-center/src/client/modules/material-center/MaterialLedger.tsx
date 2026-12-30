/** 物资台账本地列表：搜索、状态与办理阶段筛选、点击页码分页、行级快捷办理与对象助手，不访问网络。 */
import { useCallback, useMemo, useState } from 'react'
import { LIST_PAGE_SIZE, Pagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialStage } from './model.ts'
import type { MaterialListItem } from './material-workspace.ts'
import type { MaterialLedgerFocus } from './material-ledger.ts'
import { filterMaterialLedger, materialPageNumbers, materialStageCounts, materialStatusOptions } from './material-ledger.ts'
import css from './material-workbench.module.css'

/** 台账详情与行内可执行动作；动作只触发回调，确认与提交由容器处理。 */
export interface MaterialLedgerAction {
  readonly label: string
  readonly onClick: () => void
  readonly primary?: boolean
}

/** 单条台账记录的动作集合与不可用原因。 */
export interface MaterialLedgerItemActions {
  readonly actions: readonly MaterialLedgerAction[]
  readonly hint?: string | undefined
}

/** 到货或盘点台账的办理阶段显示名称。 */
export interface MaterialLedgerStageLabels {
  readonly pending: string
  readonly done: string
}

/** 台账来源的读取状态；受限与失败不伪装成空集合。 */
export interface MaterialLedgerRead {
  readonly state: 'ready' | 'loading' | 'denied' | 'failure'
}

/** 物资台账列表属性。 */
export interface MaterialLedgerProps {
  readonly title: string
  readonly ariaLabel: string
  readonly read: MaterialLedgerRead | undefined
  readonly items: readonly MaterialListItem[]
  readonly note: string
  readonly assistantName: string
  readonly assistantPrompts: readonly string[]
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly searchPlaceholder?: string | undefined
  readonly stageLabels?: MaterialLedgerStageLabels | undefined
  readonly initialStage?: MaterialStage | undefined
  readonly initialQuery?: string | undefined
  readonly initialStatus?: string | undefined
  readonly focus?: MaterialLedgerFocus | undefined
  readonly actionsFor?: ((item: MaterialListItem) => MaterialLedgerItemActions | undefined) | undefined
}

function stateText(read: MaterialLedgerRead | undefined): string {
  if (read?.state === 'denied') return '当前账号没有该业务数据的读取权限。'
  if (read?.state === 'failure') return '读取失败，请稍后重试。'
  if (read?.state === 'ready') return '暂无符合条件的记录。'
  return '正在读取业务记录…'
}

/**
 * 渲染物资台账列表与详情面板。
 * @param props - 台账数据、筛选初始值、行内动作与助手回调。
 * @returns 台账列表、分页与详情区域。
 */
export function MaterialLedger({
  title, ariaLabel, read, items, note, assistantName, assistantPrompts, onAskAssistant,
  searchPlaceholder, stageLabels, initialStage, initialQuery, initialStatus, focus, actionsFor,
}: MaterialLedgerProps) {
  const [query, setQuery] = useState(initialQuery ?? '')
  const [status, setStatus] = useState(initialStatus ?? '')
  const [stage, setStage] = useState<MaterialStage | 'all'>(initialStage ?? 'all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const [focusDismissed, setFocusDismissed] = useState(false)
  const state = read?.state ?? 'loading'
  const activeFocus = focusDismissed ? undefined : focus
  const statusOptions = useMemo(() => materialStatusOptions(items), [items])
  const stageCounts = useMemo(() => materialStageCounts(items), [items])
  const stageFilterLabels = stageLabels !== undefined && items.some(item => item.stage !== undefined)
    ? stageLabels : undefined
  const visible = useMemo(() => filterMaterialLedger(items, { query, status, stage, focus: activeFocus }),
    [items, query, status, stage, activeFocus])
  const range = pageWindow(visible.length, page)
  const pageItems = visible.slice(range.start, range.end)
  const selected = pageItems.find(item => item.id === selectedId) ?? pageItems[0]
  const detailActions = selected === undefined ? undefined : actionsFor?.(selected)
  const resetSelection = (): void => { setSelectedId(''); setQuestion('') }
  const changePage = useCallback((next: number) => { setPage(next); resetSelection() }, [])
  const changeStage = (next: MaterialStage | 'all'): void => { setStage(next); setPage(1); resetSelection() }
  const clearFocus = (): void => { setFocusDismissed(true); setPage(1); resetSelection() }
  const ask = (prompt: string): void => {
    if (selected === undefined || onAskAssistant === undefined) return
    onAskAssistant(`请基于以下业务对象回答问题或生成核对摘要。\n${selected.promptContext}\n\n问题：${prompt}`)
  }
  const emptyText = items.length > 0 && activeFocus !== undefined
    ? `「${activeFocus.title}」当前没有记录。`
    : state === 'ready' && items.length > 0 ? '当前筛选条件下没有记录，请调整搜索或筛选条件。' : stateText(read)
  return <div className={css.workbench}>
    <section className={css.listPanel} aria-label={ariaLabel}>
      <header className={css.listHeader}>
        <div>
          <h2>{title}</h2>
          <span>{state === 'ready' ? `共 ${items.length} 条` : state === 'loading' ? '正在读取…' : state === 'denied' ? '权限受限' : '读取失败'}</span>
        </div>
      </header>
      {activeFocus !== undefined && <div className={css.focusBar} role="status">
        <span>当前查看：{activeFocus.title} · {visible.length} 条</span>
        <button type="button" className={css.focusClear} onClick={clearFocus}>清除筛选</button>
      </div>}
      <div className={css.workbenchTools}>
        {statusOptions.length > 1 && <select className={css.ledgerSelect} aria-label={`${title}状态筛选`} value={status}
          onChange={(event) => { setStatus(event.currentTarget.value); setPage(1); resetSelection() }}>
          <option value="">全部状态</option>
          {statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>}
        <label className={css.workbenchSearch}>
          <span>搜索</span>
          <input type="search" className={css.workbenchSearchInput} aria-label={`搜索${title}`}
            placeholder={searchPlaceholder ?? '搜索编号、名称、状态或关联对象…'} value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(1); resetSelection() }} />
        </label>
        <span className={css.matchCount}>{state === 'ready' ? `${visible.length} 条匹配` : ''}</span>
        {stageFilterLabels !== undefined && <div className={css.stageFilters} role="group" aria-label={`${title}办理阶段`}>
          <button type="button" className={css.priorityToggle} aria-pressed={stage === 'all'}
            onClick={() => { changeStage('all') }}>全部 ({items.length})</button>
          <button type="button" className={css.priorityToggle} aria-pressed={stage === 'pending'}
            onClick={() => { changeStage('pending') }}>{stageFilterLabels.pending} ({stageCounts.pending})</button>
          <button type="button" className={css.priorityToggle} aria-pressed={stage === 'done'}
            onClick={() => { changeStage('done') }}>{stageFilterLabels.done} ({stageCounts.done})</button>
        </div>}
      </div>
      {state !== 'ready' ? <p className={css.listState} role={state === 'failure' || state === 'denied' ? 'alert' : 'status'}>{stateText(read)}</p>
        : visible.length === 0 ? <p className={css.listState} role="status">{emptyText}</p>
          : <div className={css.listRows}>
            {pageItems.map((item) => {
              const rowActions = actionsFor?.(item)
              const quick = rowActions?.actions.find(action => action.primary === true) ?? rowActions?.actions[0]
              return <div key={item.id} className={css.listRowWrap} data-current={selected?.id === item.id ? 'true' : undefined}>
                <button type="button" className={css.listRowSelect}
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
                </button>
                {quick !== undefined && <button type="button" className={css.rowAction}
                  aria-label={`${quick.label} · ${item.title}`} title={`${quick.label} · ${item.title}`}
                  onClick={quick.onClick}>{quick.label}</button>}
              </div>
            })}
          </div>}
      {visible.length > 0 && range.pageCount > 1 && <Pagination page={range.page} pageCount={range.pageCount}
        pages={materialPageNumbers(range.page, range.pageCount)} pageSize={LIST_PAGE_SIZE}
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
              data-primary={action.primary === true ? 'true' : undefined}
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
