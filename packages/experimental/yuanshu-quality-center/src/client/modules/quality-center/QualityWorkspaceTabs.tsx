/** 质量中心业务页签：检验与任务、不合格与异常、闭环与追溯。 */
import { useCallback, useMemo, useState } from 'react'
import { ManagementTabs, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityClosureView, QualityInspectionView, QualityIssueView, QualitySnapshot } from './model.ts'
import type { QualityWorkspace } from './quality-workspace.ts'
import { QualityDataWorkbench } from './QualityDataWorkbench.tsx'
import { QualityPagination } from './QualityPagination.tsx'
import { qualityActionView } from './quality-write.ts'
import css from './quality-center.module.css'

interface TabProps {
  readonly snapshot: QualitySnapshot | undefined
  readonly workspace: QualityWorkspace
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
}

const INSPECTION_TABS: readonly { readonly id: QualityInspectionView; readonly label: string }[] = [
  { id: 'records', label: '检验记录' },
  { id: 'plans', label: '检验计划' },
  { id: 'tasks', label: '检验任务' },
]
const ISSUE_TABS: readonly { readonly id: QualityIssueView; readonly label: string }[] = [
  { id: 'ncm', label: '不合格品单' },
  { id: 'exceptions', label: '质量异常' },
]
const CLOSURE_TABS: readonly { readonly id: QualityClosureView; readonly label: string }[] = [
  { id: 'arrivals', label: '到货批次关联' },
  { id: 'capa', label: 'CAPA 与放行' },
]
const INSPECTION_PROMPTS = ['汇总这项检验的关键信息', '核对这项检验关联的异常与不合格'] as const
const PLAN_PROMPTS = ['说明这项检验计划的要点', '核对计划的检验类型与采样规则'] as const
const NCM_PROMPTS = ['汇总这项不合格的处置与关联证据', '生成这项不合格的跟进摘要'] as const
const EXCEPTION_PROMPTS = ['汇总这项异常的原因与整改措施', '生成这项异常的跟进摘要'] as const
const ARRIVAL_PROMPTS = ['核对这批到货关联的检验与质量异常', '列出这批到货需要关注的风险'] as const

/** 检验与任务页签：检验记录可登记检验结论，检验计划只读查询；检验任务说明当前可用的检验入口。 */
export function QualityInspectionsTab({ snapshot, workspace, onAskAssistant, onRequestWrite, view, onViewChange }: TabProps & {
  readonly view: QualityInspectionView
  readonly onViewChange: (view: QualityInspectionView) => void
}) {
  const changeSub = useCallback((value: string) => {
    if (value === 'records' || value === 'plans' || value === 'tasks') onViewChange(value)
  }, [onViewChange])
  return <>
    <ManagementTabs label="检验与任务视图" value={view} variant="segmented" onChange={changeSub} items={INSPECTION_TABS} />
    {view === 'records' && <QualityDataWorkbench key="inspections" title="检验记录" ariaLabel="检验记录"
      read={snapshot?.inspections} items={workspace.inspections} assistantPrompts={INSPECTION_PROMPTS}
      note="当前可在右侧登记检验结论，关键字段缺失时不可办理；提交需二次确认，成功后重新读取质量数据；检验审批请回到业务单据流程。"
      writeKind="inspection" onAskAssistant={onAskAssistant} onRequestWrite={onRequestWrite} />}
    {view === 'plans' && <QualityDataWorkbench key="plans" title="检验计划" ariaLabel="检验计划"
      read={snapshot?.['inspection-plans']} items={workspace.plans} assistantPrompts={PLAN_PROMPTS}
      note="只读视图：检验计划用于核对采样规则与版本；新建或变更计划请回到业务单据流程。"
      onAskAssistant={onAskAssistant} />}
    {view === 'tasks' && <section className={css.pendingPanel} aria-label="检验任务">
      <h2>检验任务暂未开放</h2>
      <p>检验任务数量、完成时间和超期情况暂不在此展示，避免用估算数字代替真实任务。当前可在「检验记录」登记检验结论，在「检验计划」核对采样规则与版本。</p>
      <ul className={css.pendingList}>
        <li>当前可用：检验记录查询与结论登记、检验计划只读核对。</li>
        <li>暂不可用：报检任务队列、计划与实际完成时间、超期任务提醒。</li>
        <li>开放后可在本页查看检验任务队列及其与检验记录、质量异常的关联。</li>
      </ul>
      <div className={css.pendingActions}>
        <button type="button" className={css.actionButton} onClick={() => { onViewChange('records') }}>查看检验记录</button>
        <button type="button" className={css.actionButton} onClick={() => { onViewChange('plans') }}>查看检验计划</button>
      </div>
    </section>}
  </>
}

/** 不合格与异常页签：不合格品单与质量异常分别检索、查看详情并接收对象级写操作入口。 */
export function QualityIssuesTab({ snapshot, workspace, onAskAssistant, onRequestWrite, view, onViewChange }: TabProps & {
  readonly view: QualityIssueView
  readonly onViewChange: (view: QualityIssueView) => void
}) {
  const changeSub = useCallback((value: string) => {
    if (value === 'ncm' || value === 'exceptions') onViewChange(value)
  }, [onViewChange])
  return <>
    <ManagementTabs label="不合格与异常视图" value={view} variant="segmented" onChange={changeSub} items={ISSUE_TABS} />
    {view === 'ncm' && <QualityDataWorkbench key="ncm" title="不合格品单" ariaLabel="不合格品单"
      read={snapshot?.['ncm-orders']} items={workspace.ncm} assistantPrompts={NCM_PROMPTS}
      note="当前可在右侧登记不合格处置，缺少不合格数量时不可办理；提交需二次确认，成功后重新读取质量数据；处置审批请回到业务单据流程。"
      writeKind="ncm" onAskAssistant={onAskAssistant} onRequestWrite={onRequestWrite} />}
    {view === 'exceptions' && <QualityDataWorkbench key="exceptions" title="质量异常" ariaLabel="质量异常"
      read={snapshot?.['quality-exceptions']} items={workspace.exceptions} assistantPrompts={EXCEPTION_PROMPTS}
      note="当前可在右侧更新异常进展、根因与整改措施，缺少异常标题时不可办理；提交需二次确认，成功后重新读取质量数据；登记、转派与关闭请回到业务单据流程。"
      writeKind="exception" onAskAssistant={onAskAssistant} onRequestWrite={onRequestWrite} />}
  </>
}

/** 闭环与追溯页签：到货批次关联保留只读台账；CAPA 与放行说明开放范围并维护质量异常整改措施。 */
export function QualityClosureTab({ snapshot, workspace, onAskAssistant, onRequestWrite, view, onViewChange }: TabProps & {
  readonly view: QualityClosureView
  readonly onViewChange: (view: QualityClosureView) => void
}) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const changeSub = useCallback((value: string) => {
    if (value === 'arrivals' || value === 'capa') onViewChange(value)
  }, [onViewChange])
  const changePage = useCallback((next: number) => { setPage(next) }, [])
  const keyword = query.trim().toLowerCase()
  const visibleExceptions = useMemo(() => workspace.exceptions.filter(item => keyword === ''
    || `${item.title} ${item.summary} ${item.status} ${item.meta}`.toLowerCase().includes(keyword)), [workspace.exceptions, keyword])
  const range = pageWindow(visibleExceptions.length, page)
  const pageExceptions = visibleExceptions.slice(range.start, range.end)
  return <>
    <ManagementTabs label="闭环与追溯视图" value={view} variant="segmented" onChange={changeSub} items={CLOSURE_TABS} />
    {view === 'arrivals' && <QualityDataWorkbench key="arrivals" title="到货批次关联" ariaLabel="到货批次关联"
      read={snapshot?.arrivals} items={workspace.arrivals} assistantPrompts={ARRIVAL_PROMPTS}
      note="按到货记录核对关联检验与质量异常；批次放行状态暂不在此展示。"
      onAskAssistant={onAskAssistant} />}
    {view === 'capa' && <>
      <section className={css.pendingPanel} aria-label="CAPA 与放行">
        <h2>CAPA 与批次放行暂未开放</h2>
        <p>当前可在下方维护质量异常的根因、纠正措施与预防措施，并通过「到货批次关联」核对检验与异常线索；不以静态流程代替真实闭环结果。</p>
        <ul className={css.pendingList}>
          <li>CAPA：计划完成日期、到期与逾期提醒、验证与关闭情况暂不展示。</li>
          <li>批次质量状态：批次放行和让步接收范围暂不展示，不能根据现有记录推断放行状态。</li>
          <li>当前替代线索：到货批次关联 → 检验记录 → 质量异常按单号逐项核对。</li>
        </ul>
      </section>
      <section className={css.pendingPanel} aria-label="整改措施维护">
        <h2>整改措施维护（质量异常）</h2>
        <p>在下方筛选并打开质量异常，维护根因、纠正措施与预防措施；提交后更新质量异常并重新读取质量数据。</p>
        <div className={css.pendingTools}>
          <input className={css.search} type="search" aria-label="搜索待整改质量异常" placeholder="搜索异常标题、说明或状态…"
            value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} />
          <span className={css.matchCount}>{workspace.exceptions.length > 0 ? `${visibleExceptions.length} 条匹配` : ''}</span>
        </div>
        {workspace.exceptions.length === 0 ? <p className={css.listState}>当前没有可维护整改措施的质量异常记录。</p>
          : visibleExceptions.length === 0 ? <p className={css.listState}>没有匹配的质量异常记录。</p>
            : <ul className={css.capaList}>
              {pageExceptions.map((item) => {
                const actionView = qualityActionView('exception', item.record)
                return <li key={item.id} className={css.capaRow}>
                  <span className={css.capaRowMain}>
                    <span className={css.capaRowTitle}>
                      <strong>{item.title}</strong>
                      {item.status !== '' && <span className={css.rowTag} data-tone={item.statusTone}>{item.status}</span>}
                    </span>
                    <small>{item.summary}</small>
                    {actionView.hint !== undefined && <small className={css.actionHint}>{actionView.hint}</small>}
                  </span>
                  {onRequestWrite !== undefined && <button type="button" className={css.actionButton}
                    disabled={actionView.action === undefined} title={actionView.hint}
                    onClick={() => { if (actionView.action !== undefined) onRequestWrite(actionView.action) }}>
                    维护整改措施
                  </button>}
                </li>
              })}
            </ul>}
        {visibleExceptions.length > 0 && <QualityPagination page={range.page} pageCount={range.pageCount}
          onPage={changePage} ariaLabel="整改措施质量异常分页" />}
      </section>
    </>}
  </>
}
