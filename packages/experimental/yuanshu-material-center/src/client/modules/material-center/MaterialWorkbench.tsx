/** 个人物资工作台：按当前员工汇总待收货与待盘点事项，提供详情、写操作入口和对象级物资助手。 */
import { useCallback, useMemo, useState } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialPersonalFilter, MaterialPersonalItem } from './material-personal.ts'
import { personalMaterialWorkbench, personalMaterialAssistantPrompt } from './material-personal.ts'
import type { MaterialMetric, MaterialRead, MaterialSnapshot, MaterialStage } from './model.ts'
import { materialActionView } from './material-write.ts'
import { MaterialFlowNav, MaterialPublicRiskPanel, type MaterialFlowStep } from './MaterialWorkbenchExtras.tsx'
import css from './material-workbench.module.css'

const FILTERS: readonly { readonly key: MaterialPersonalFilter; readonly label: string }[] = [
  { key: 'all', label: '全部' }, { key: 'arrival', label: '到货收货' }, { key: 'stock-check', label: '盘点' },
]
const FILTER_SOURCE: Readonly<Record<Exclude<MaterialPersonalFilter, 'all'>, string>> = {
  arrival: 'arrivals', 'stock-check': 'stock-checks',
}
const KIND_LABEL: Readonly<Record<MaterialPersonalItem['kind'], string>> = {
  arrival: '到货收货', 'stock-check': '盘点',
}

function identityStateText(state: 'loading' | 'denied' | 'failure'): string {
  return state === 'denied' ? '无法读取当前员工身份或权限，个人物资待办暂不可用。'
    : state === 'failure' ? '当前员工身份读取失败，请稍后重试或检查登录状态。' : '正在读取当前员工身份…'
}

function sourceStateText(state: 'loading' | 'denied' | 'failure'): string {
  return state === 'denied' ? '权限受限' : state === 'failure' ? '读取失败' : '正在读取'
}

/** 来源就绪时返回真实数量说明，未就绪时保留加载、受限或失败状态。 */
function sourceDetail(read: MaterialRead | undefined, ready: (count: number) => string): string {
  if (read === undefined) return sourceStateText('loading')
  if (read.state === 'ready') return ready(read.rows.length)
  return sourceStateText(read.state)
}

function writeActionLabel(kind: MaterialPersonalItem['kind']): string {
  return kind === 'arrival' ? '确认收货' : '完成盘点'
}

function matchesQuery(item: MaterialPersonalItem, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  return [item.title, item.status, item.summary, item.meta, item.side ?? '', item.tags.join(' '),
    ...item.fields.map(field => `${field.label} ${field.value}`)]
    .some(text => text.toLowerCase().includes(needle))
}

/** 渲染个人物资工作台：岗位动线、公共风险、筛选、分页队列、详情与写操作入口。 */
export function MaterialWorkbench({ snapshot, access, t, onAskAssistant, onRequestWrite,
  riskMetrics, onOpenRisk, onOpenAnalysis, onOpenInventory, onOpenArrivals, onOpenStockChecks }: {
  readonly snapshot: MaterialSnapshot | undefined
  readonly access: PersonalAccess | undefined
  readonly t: WorkbenchT
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onRequestWrite?: (action: BusinessWriteAction) => void
  readonly riskMetrics?: readonly MaterialMetric[] | undefined
  readonly onOpenRisk?: ((metric: MaterialMetric) => void) | undefined
  readonly onOpenAnalysis?: (() => void) | undefined
  readonly onOpenInventory?: (() => void) | undefined
  readonly onOpenArrivals?: ((stage?: MaterialStage) => void) | undefined
  readonly onOpenStockChecks?: ((stage?: MaterialStage) => void) | undefined
}) {
  const queue = useMemo(() => personalMaterialWorkbench(snapshot, access, t), [snapshot, access, t])
  const [filter, setFilter] = useState<MaterialPersonalFilter>('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const [query, setQuery] = useState('')
  const [priorityOnly, setPriorityOnly] = useState(false)
  const noticeStates = useMemo(() => new Map(queue.notices.map(notice => [notice.key, notice.state])), [queue.notices])
  const changePage = useCallback((next: number) => { setPage(next); setSelectedId(''); setQuestion('') }, [])
  if (queue.state !== 'ready') {
    return <section className={css.personalState} role={queue.state === 'failure' || queue.state === 'denied' ? 'alert' : 'status'}>
      <h2>我的物资工作台</h2>
      <p>{identityStateText(queue.state)}</p>
      <p className={css.detailNote}>个人物资待办只显示分配给当前员工的事项，不读取或展示其他员工的待办。</p>
    </section>
  }
  const filteredGroups = queue.groups.map(group => ({
    ...group,
    items: group.items.filter(item => (filter === 'all' || item.filter === filter)
      && (!priorityOnly || item.group !== 'open') && matchesQuery(item, query)),
  })).filter(group => group.items.length > 0)
  const flat = filteredGroups.flatMap(group => group.items.map(item => ({ group, item })))
  const range = pageWindow(flat.length, page)
  const pageEntries = flat.slice(range.start, range.end)
  const pageGroups: { key: string; label: string; total: number; items: MaterialPersonalItem[] }[] = []
  for (const entry of pageEntries) {
    const last = pageGroups.at(-1)
    if (last?.key === entry.group.key) last.items.push(entry.item)
    else pageGroups.push({ key: entry.group.key, label: entry.group.label, total: entry.group.items.length, items: [entry.item] })
  }
  const selected = pageEntries.find(entry => entry.item.id === selectedId)?.item ?? pageEntries[0]?.item
  const actions = selected === undefined ? undefined : materialActionView(selected.source, access, selected.kind)
  const changeFilter = (next: MaterialPersonalFilter): void => {
    setFilter(next); setPage(1); setSelectedId(''); setQuestion('')
  }
  const changeQuery = (next: string): void => {
    setQuery(next); setPage(1); setSelectedId(''); setQuestion('')
  }
  const togglePriority = (): void => {
    setPriorityOnly(value => !value); setPage(1); setSelectedId(''); setQuestion('')
  }
  const ask = (prompt: string): void => {
    if (selected === undefined || onAskAssistant === undefined) return
    onAskAssistant(personalMaterialAssistantPrompt(selected, prompt))
  }
  const countLabel = (key: MaterialPersonalFilter): string => {
    if (key === 'all') return String(queue.items.length)
    return noticeStates.has(FILTER_SOURCE[key]) ? '—' : String(queue.counts[key])
  }
  const riskCount = riskMetrics === undefined ? 0
    : riskMetrics.filter(metric => metric.state === 'ready' && (metric.value ?? 0) > 0).length
  const flowSteps: readonly MaterialFlowStep[] = [
    { id: 'arrivals', title: '到货收货',
      detail: sourceDetail(snapshot?.arrivals, count => `待我收货 ${queue.counts.arrival} 项 · 全部 ${count} 条`),
      hint: '核对到货记录并确认收货', disabled: onOpenArrivals === undefined, onClick: () => { onOpenArrivals?.('pending') } },
    { id: 'inventory', title: '库存台账',
      detail: sourceDetail(snapshot?.inventory, count => `库存台账 ${count} 条 · 按仓库核对数量`),
      hint: '查看库存数量、库位与批次', disabled: onOpenInventory === undefined, onClick: () => { onOpenInventory?.() } },
    { id: 'stock-checks', title: '盘点差异',
      detail: sourceDetail(snapshot?.['stock-checks'], count => `待我盘点 ${queue.counts['stock-check']} 项 · 全部 ${count} 张`),
      hint: '办理盘点并查看差异汇总', disabled: onOpenStockChecks === undefined, onClick: () => { onOpenStockChecks?.('pending') } },
    { id: 'risks', title: '库存风险',
      detail: riskMetrics === undefined ? '查看低库存、负库存与逾期盘点' : `当前有 ${riskCount} 类公共风险需核对`,
      hint: '下钻到库存分析与对应台账', disabled: onOpenAnalysis === undefined, onClick: () => { onOpenAnalysis?.() } },
  ]
  return <div className={css.personalWorkbench}>
    <MaterialFlowNav steps={flowSteps} />
    <div className={css.personalKpis} aria-label="我的物资待办概览">
      {queue.kpis.map(kpi => <button type="button" key={kpi.key} className={css.personalKpi} data-tone={kpi.tone}
        aria-pressed={filter === kpi.key} onClick={() => { changeFilter(kpi.key) }}>
        <span>{kpi.label}</span><strong>{kpi.value}</strong><small>{kpi.detail}</small>
      </button>)}
    </div>
    {queue.notices.length > 0 && <div className={css.personalNotices} role="status">
      {queue.notices.map(notice => <span key={notice.key}>{notice.label}：{notice.state === 'denied' ? '权限受限' : notice.state === 'failure' ? '读取失败' : '正在读取'}</span>)}
    </div>}
    {riskMetrics !== undefined
      ? <MaterialPublicRiskPanel metrics={riskMetrics} riskNote={queue.riskNote} t={t}
        onOpenRisk={onOpenRisk} onOpenAnalysis={onOpenAnalysis} />
      : <p className={css.riskNote}>{queue.riskNote}</p>}
    <div className={css.workbench}>
      <section className={css.listPanel} aria-label="我的物资待办队列">
        <header className={css.listHeader}><div><h2>我的物资待办</h2><span>共 {queue.items.length} 项{flat.length !== queue.items.length ? ` · 当前 ${flat.length} 项` : ''}</span></div></header>
        <div className={css.personalFilterBoard}>
          <div className={css.personalFilterRow}>
            <span className={css.personalFilterLabel}>事项状态</span>
            <div className={css.personalFilterOptions} role="group" aria-label="个人物资待办状态筛选">
              <button type="button" className={css.personalFilter} aria-pressed={!priorityOnly}
                onClick={() => { if (priorityOnly) togglePriority() }}>全部状态</button>
              <button type="button" className={css.personalFilter} aria-pressed={priorityOnly} onClick={togglePriority}>
                只看逾期与临期
              </button>
            </div>
          </div>
          <div className={css.personalFilterRow}>
            <span className={css.personalFilterLabel}>事项类型</span>
            <div className={css.personalFilterOptions} role="group" aria-label="个人物资待办筛选">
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
            <input type="search" className={css.workbenchSearchInput} aria-label="搜索我的物资待办"
              placeholder="按标题、编号、状态或负责人搜索" value={query}
              onChange={(event) => { changeQuery(event.target.value) }} />
          </label>
        </div>
        {flat.length === 0 ? <p className={css.listState}>{queue.items.length === 0 ? '当前没有分配给你的物资待办事项，可通过上方办理动线查看台账或库存风险。' : '当前筛选下没有待处理事项。'}</p>
          : <>
            <div className={css.personalTableHead} aria-hidden="true">
              <span>事项名称</span><span>事项类型</span><span>截止 / 提示</span><span>事项说明</span><span>操作</span>
            </div>
            <div className={css.listRows}>
              {pageGroups.map(group => <section key={group.key} className={css.personalGroup}>
                <h3 className={css.personalGroupTitle} data-danger={group.key === 'overdue' ? 'true' : undefined}>{group.label} · {group.total}</h3>
                {group.items.map((item) => {
                  const writeAction = onRequestWrite === undefined ? undefined
                    : materialActionView(item.source, access, item.kind).action
                  const writeLabel = writeActionLabel(item.kind)
                  return <div key={item.id} className={css.listRowWrap} data-current={selected?.id === item.id ? 'true' : undefined}>
                    <button type="button" className={css.listRowSelect}
                      aria-current={selected?.id === item.id ? 'true' : undefined}
                      onClick={() => { setSelectedId(item.id); setQuestion('') }}>
                      <span className={css.tableNameCell}>
                        <span className={css.rowTitle}>{item.title}</span>
                        <span className={css.tableInlineMeta}>
                          <span className={css.rowTag} data-tone={item.statusTone}>{item.status}</span>
                          {item.tags.map(tag => <span key={tag} className={css.rowTag} data-tone="accent">{tag}</span>)}
                        </span>
                      </span>
                      <span className={css.tableTypeCell}>{KIND_LABEL[item.kind]}</span>
                      <span className={css.tableSideCell}>{item.side ?? '— — —'}</span>
                      <span className={css.tableDescCell}>
                        <span className={css.rowSummary}>{item.summary}</span>
                        <span className={css.rowMeta}>{item.meta}</span>
                      </span>
                    </button>
                    {writeAction !== undefined
                      ? <button type="button" className={css.rowAction}
                        aria-label={`${writeLabel} · ${item.title}`} title={`${writeLabel} · ${item.title}`}
                        onClick={() => { onRequestWrite?.(writeAction) }}>{writeLabel}</button>
                      : <span className={css.tableActionCell}>查看</span>}
                  </div>
                })}
              </section>)}
            </div>
          </>}
        {flat.length > 0 && <ListPagination page={range.page} pageCount={range.pageCount}
          onPage={changePage} ariaLabel="个人物资待办分页" />}
      </section>
      <aside className={css.detailPanel} aria-label="我的物资待办详情">
        {selected === undefined ? <p className={css.listState}>选择左侧我的物资待办查看字段与操作。</p> : <>
          <header className={css.detailHeader}>
            <div className={css.detailTitleRow}>
              <h2>{selected.title}</h2>
              <span className={css.rowTag} data-tone={selected.statusTone}>{selected.status}</span>
              {selected.tags.map(tag => <span key={tag} className={css.rowTag} data-tone="accent">{tag}</span>)}
            </div>
            <p className={css.detailMeta}>{selected.meta}</p>
          </header>
          <div className={css.detailBody}>
            <dl className={css.fields}>{selected.fields.map(field =>
              <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
            {onRequestWrite !== undefined && <section className={css.writeActions} aria-label="可执行操作">
              {actions?.action !== undefined && <button type="button" className={css.actionButton} data-primary="true"
                onClick={() => { onRequestWrite(actions.action as BusinessWriteAction) }}>{selected.kind === 'arrival' ? '确认收货' : '完成盘点'}</button>}
              {actions?.hint !== undefined && <p className={css.actionHint}>{actions.hint}</p>}
            </section>}
            <section className={css.detailMore} aria-label="更多信息与帮助">
              <p className={css.detailMoreTitle}>更多信息与帮助</p>
              <div className={css.detailMoreBody}>
                <p className={css.detailNote}>写操作需二次确认，提交成功后自动重新读取数据；当前仅提供到货收货与盘点完成入口，其他处置请回到业务单据流程。</p>
                <section className={css.assistant} aria-label="物资助手">
                  <header className={css.assistantHead}><strong>物资助手 · 已带入当前待办</strong><span>我的物资待办</span></header>
                  <div className={css.assistantPrompts}>
                    {selected.assistantPrompts.map(prompt => <button type="button" key={prompt} className={css.assistantPrompt}
                      disabled={onAskAssistant === undefined} onClick={() => { ask(prompt) }}>{prompt}</button>)}
                  </div>
                  <form className={css.assistantForm} onSubmit={(event) => {
                    event.preventDefault()
                    const value = question.trim()
                    if (value === '' || onAskAssistant === undefined) return
                    ask(value); setQuestion('')
                  }}>
                    <input className={css.assistantInput} aria-label="物资助手提问" placeholder="向物资助手提问，或描述要核对的材料…"
                      value={question} disabled={onAskAssistant === undefined} onChange={(event) => { setQuestion(event.target.value) }} />
                    <button type="submit" className={css.assistantSend}
                      disabled={onAskAssistant === undefined || question.trim() === ''}>发送</button>
                  </form>
                  {onAskAssistant === undefined && <p className={css.assistantDisabled}>当前环境未连接物资助手，可先查看字段。</p>}
                </section>
              </div>
            </section>
          </div>
        </>}
      </aside>
    </div>
  </div>
}
