/** 个人质量工作台：按当前员工汇总待我检验、待我处理的不合格与质量异常，提供快捷入口、详情、写操作和对象级助手。 */
import { useCallback, useMemo, useState } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualitySnapshot } from './model.ts'
import type { QualityQuickTarget } from './quality-navigation.ts'
import { personalQualityAssistantPrompt, personalQualityWorkbench } from './quality-personal.ts'
import type { PersonalQualityFilter, PersonalQualityItem } from './quality-personal.ts'
import { qualityActionView, QUALITY_WRITE_LABELS } from './quality-write.ts'
import { QualityPagination } from './QualityPagination.tsx'
import { QualityQuickLinks } from './QualityQuickLinks.tsx'
import css from './quality-center.module.css'

const FILTERS: readonly { readonly key: PersonalQualityFilter; readonly label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'inspection', label: '检验' },
  { key: 'ncm', label: '不合格' },
  { key: 'exception', label: '异常' },
]
const FILTER_SOURCE: Readonly<Record<Exclude<PersonalQualityFilter, 'all'>, string>> = {
  inspection: 'inspections', ncm: 'ncm-orders', exception: 'quality-exceptions',
}
const FILTER_LABEL: Readonly<Record<PersonalQualityFilter, string>> = {
  all: '全部', inspection: '检验', ncm: '不合格', exception: '异常',
}

type UrgencyFilter = 'all' | 'hot' | 'overdue' | 'due'

function identityStateText(state: 'loading' | 'denied' | 'failure'): string {
  return state === 'denied' ? '无法读取当前员工身份，个人质量待办暂不可用。'
    : state === 'failure' ? '当前员工身份读取失败，请稍后重试或检查登录状态。' : '正在读取当前员工身份…'
}

function matchesQuery(item: PersonalQualityItem, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  return [item.title, item.status, item.summary, item.meta, item.side ?? '', item.tags.join(' '),
    ...item.fields.map(field => `${field.label} ${field.value}`)]
    .some(text => text.toLowerCase().includes(needle))
}

function matchesUrgency(item: PersonalQualityItem, urgency: UrgencyFilter): boolean {
  if (urgency === 'all') return true
  if (urgency === 'hot') return item.group !== 'open'
  return item.group === urgency
}

/** 渲染个人质量待办概览、快捷入口、分组队列、详情、写操作入口与质量助手。 */
export function QualityWorkbench({ snapshot, t, onAskAssistant, onRequestWrite, onOpenQuick }: {
  readonly snapshot: QualitySnapshot | undefined
  readonly t: WorkbenchT
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
  readonly onOpenQuick?: ((target: QualityQuickTarget) => void) | undefined
}) {
  const queue = useMemo(() => personalQualityWorkbench(snapshot, t), [snapshot, t])
  const [filter, setFilter] = useState<PersonalQualityFilter>('all')
  const [urgency, setUrgency] = useState<UrgencyFilter>('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const [query, setQuery] = useState('')
  const noticeStates = useMemo(() => new Map(queue.notices.map(notice => [notice.key, notice.state])), [queue.notices])
  const changePage = useCallback((next: number) => {
    setPage(next)
    setSelectedId('')
    setQuestion('')
  }, [])
  const changeUrgency = (next: UrgencyFilter): void => {
    setUrgency(next)
    setPage(1)
    setSelectedId('')
    setQuestion('')
  }
  if (queue.state !== 'ready') {
    return <div className={css.personalWorkbench}>
      <QualityQuickLinks onOpen={onOpenQuick} />
      <section className={css.personalState} role={queue.state === 'failure' || queue.state === 'denied' ? 'alert' : 'status'}>
        <h2>我的质量工作台</h2>
        <p>{identityStateText(queue.state)}</p>
        <p className={css.detailNote}>个人质量待办只显示分配给当前员工的事项，不读取或展示其他员工的待办；仍可从上方快捷入口进入业务台账。</p>
      </section>
    </div>
  }
  const filteredGroups = queue.groups.map(group => ({
    ...group,
    items: group.items.filter(item => (filter === 'all' || item.filter === filter)
      && matchesUrgency(item, urgency) && matchesQuery(item, query)),
  })).filter(group => group.items.length > 0)
  const actionableCount = queue.items.filter(item => item.actionable).length
  const flat = filteredGroups.flatMap(group => group.items.map(item => ({ group, item })))
  const range = pageWindow(flat.length, page)
  const pageEntries = flat.slice(range.start, range.end)
  const pageGroups: { key: string; label: string; total: number; items: PersonalQualityItem[] }[] = []
  for (const entry of pageEntries) {
    const last = pageGroups.at(-1)
    if (last?.key === entry.group.key) last.items.push(entry.item)
    else pageGroups.push({ key: entry.group.key, label: entry.group.label, total: entry.group.items.length, items: [entry.item] })
  }
  const selected = pageEntries.find(entry => entry.item.id === selectedId)?.item ?? pageEntries[0]?.item
  const actionView = selected === undefined ? undefined : qualityActionView(selected.kind, selected.record)
  const writeAction = onRequestWrite === undefined ? undefined : actionView?.action
  const changeFilter = (next: PersonalQualityFilter): void => {
    setFilter(next)
    setPage(1)
    setSelectedId('')
    setQuestion('')
  }
  const changeQuery = (next: string): void => {
    setQuery(next)
    setPage(1)
    setSelectedId('')
    setQuestion('')
  }
  const togglePriority = (): void => {
    changeUrgency(urgency === 'hot' ? 'all' : 'hot')
  }
  const selectItem = (id: string): void => {
    setSelectedId(id)
    setQuestion('')
  }
  const ask = (prompt: string): void => {
    if (selected === undefined || onAskAssistant === undefined) return
    onAskAssistant(personalQualityAssistantPrompt(selected, prompt))
  }
  const countLabel = (key: PersonalQualityFilter): string => {
    if (key === 'all') return String(queue.items.length)
    return noticeStates.has(FILTER_SOURCE[key]) ? '—' : String(queue.counts[key])
  }
  return <div className={css.personalWorkbench}>
    <QualityQuickLinks onOpen={onOpenQuick} />
    <div className={css.personalKpis} aria-label="我的质量待办概览">
      {queue.kpis.map(kpi => <button type="button" key={kpi.key} className={css.personalKpi} data-tone={kpi.tone}
        aria-pressed={filter === kpi.key} onClick={() => { changeFilter(kpi.key) }}>
        <span>{kpi.label}</span><strong>{kpi.value}</strong><small>{kpi.detail}</small>
      </button>)}
    </div>
    {queue.notices.length > 0 && <div className={css.personalNotices} role="status">
      {queue.notices.map(notice => <span key={notice.key}>{notice.label}：{notice.state === 'denied' ? '权限受限' : notice.state === 'failure' ? '读取失败' : '正在读取'}</span>)}
    </div>}
    <div className={css.workbench}>
      <section className={css.listPanel} aria-label="我的质量待办队列">
        <header className={css.listHeader}>
          <div><h2>我的质量待办</h2><span>共 {queue.items.length} 项{flat.length !== queue.items.length ? ` · 当前 ${flat.length} 项` : ''}{actionableCount > 0 ? ` · 可直接办理 ${actionableCount} 项` : ''}</span></div>
        </header>
        <div className={css.personalFilterBoard}>
          <div className={css.personalFilterRow}>
            <span className={css.personalFilterLabel}>事项状态</span>
            <div className={css.personalFilterOptions} role="group" aria-label="个人质量待办状态筛选">
              {queue.overdue > 0 && <button type="button" className={css.personalFilter} data-tone="danger"
                aria-pressed={urgency === 'overdue'} onClick={() => { changeUrgency(urgency === 'overdue' ? 'all' : 'overdue') }}>
                已逾期 {queue.overdue} 项
              </button>}
              {queue.due > 0 && <button type="button" className={css.personalFilter} data-tone="warn"
                aria-pressed={urgency === 'due'} onClick={() => { changeUrgency(urgency === 'due' ? 'all' : 'due') }}>
                七日内到期 {queue.due} 项
              </button>}
              <button type="button" className={css.personalFilter} aria-pressed={urgency === 'hot'} onClick={togglePriority}>
                只看逾期与临期
              </button>
            </div>
          </div>
          <div className={css.personalFilterRow}>
            <span className={css.personalFilterLabel}>事项类型</span>
            <div className={css.personalFilterOptions} role="group" aria-label="个人质量待办筛选">
              {FILTERS.map(item => <button type="button" key={item.key} className={css.personalFilter}
                aria-pressed={filter === item.key} onClick={() => { changeFilter(item.key) }}>
                {item.label} ({countLabel(item.key)})
              </button>)}
            </div>
          </div>
        </div>
        <div className={css.workbenchTools}>
          <label className={css.workbenchSearch}>
            <span>搜索</span>
            <input type="search" className={css.workbenchSearchInput} aria-label="搜索我的质量待办"
              placeholder="按标题、编号、状态或负责人搜索" value={query}
              onChange={(event) => { changeQuery(event.target.value) }} />
          </label>
        </div>
        {flat.length === 0 ? <p className={css.listState}>{queue.items.length === 0 ? '当前没有分配给你的质量待办事项。' : '当前筛选下没有待处理事项。'}</p>
          : <>
            <div className={css.personalTableHead} aria-hidden="true">
              <span>事项名称</span><span>事项类型</span><span>截止 / 提示</span><span>事项说明</span><span>操作</span>
            </div>
            <div className={css.listRows}>
              {pageGroups.map(group => <section key={group.key} className={css.personalGroup}>
                <h3 className={css.personalGroupTitle} data-danger={group.key === 'overdue' ? 'true' : undefined}>
                  {group.label} · {group.total}
                </h3>
                {group.items.map(item => <button type="button" key={item.id} className={css.listRow}
                  aria-current={selected?.id === item.id ? 'true' : undefined} onClick={() => { selectItem(item.id) }}>
                  <span className={css.tableNameCell}>
                    <span className={css.rowTitle}>{item.title}</span>
                    <span className={css.tableInlineMeta}>
                      <span className={css.rowTag} data-tone={item.statusTone}>{item.status}</span>
                      {item.tags.map(tag => <span key={tag} className={css.rowTag} data-tone="accent">{tag}</span>)}
                      {item.actionable && <span className={css.rowTag} data-tone="ok">可办理</span>}
                    </span>
                  </span>
                  <span className={css.tableTypeCell}>{FILTER_LABEL[item.filter]}</span>
                  <span className={css.tableSideCell}>{item.side ?? '— — —'}</span>
                  <span className={css.tableDescCell}>
                    <span className={css.rowSummary}>{item.summary}</span>
                    <span className={css.rowMeta}>{item.meta}</span>
                  </span>
                  <span className={css.tableActionCell}>查看</span>
                </button>)}
              </section>)}
            </div>
          </>}
        {flat.length > 0 && <QualityPagination page={range.page} pageCount={range.pageCount}
          onPage={changePage} ariaLabel="个人质量待办分页" />}
      </section>
      <aside className={css.detailPanel} aria-label="我的质量待办详情">
        {selected === undefined ? <p className={css.listState}>选择左侧我的质量待办查看字段与质量助手。</p> : <>
          <header className={css.detailHeader}>
            <div className={css.detailTitleRow}>
              <h2>{selected.title}</h2>
              <span className={css.rowTag} data-tone={selected.statusTone}>{selected.status}</span>
              {selected.tags.map(tag => <span key={tag} className={css.rowTag} data-tone="accent">{tag}</span>)}
            </div>
            <p className={css.detailMeta}>{selected.meta}</p>
          </header>
          <div className={css.detailBody}>
            {onRequestWrite !== undefined && <section className={css.writeActions} aria-label="可执行操作">
              {writeAction !== undefined && <button type="button" className={css.actionButton} data-primary="true"
                onClick={() => { onRequestWrite(writeAction) }}>{QUALITY_WRITE_LABELS[selected.kind]}</button>}
              {actionView?.hint !== undefined && <p className={css.actionHint}>{actionView.hint}</p>}
            </section>}
            <dl className={css.fields}>{selected.fields.map(field =>
              <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
            <section className={css.detailMore} aria-label="更多信息与帮助">
              <p className={css.detailMoreTitle}>更多信息与帮助</p>
              <div className={css.detailMoreBody}>
                <p className={css.detailNote}>写操作需二次确认，提交成功后自动重新读取质量数据；当前可办理检验结论、不合格处置与异常进展，其他审批与关闭请回到业务单据流程。</p>
                <section className={css.assistant} aria-label="质量助手">
                  <header className={css.assistantHead}><strong>质量助手 · 已带入当前待办</strong><span>我的质量待办</span></header>
                  <div className={css.assistantPrompts}>
                    {selected.assistantPrompts.map(prompt => <button type="button" key={prompt} className={css.assistantPrompt}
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
  </div>
}
