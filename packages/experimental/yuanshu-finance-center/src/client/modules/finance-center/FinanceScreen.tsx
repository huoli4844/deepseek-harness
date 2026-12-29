/** 财务中心页面结构：工作台、单据台账、项目预算与成本、支出与工资及其分段子视图。 */
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { RoleBusinessFlow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ExpenditurePanel } from './ExpenditurePanel.tsx'
import type { ExpenditureBoard } from './expenditure-model.ts'
import { FinanceAnalysisView } from './FinanceAnalysisView.tsx'
import { financeAnalysisView } from './finance-analysis-viewmodel.ts'
import type { FinanceAnalysisDrill } from './finance-analysis-model.ts'
import { FinanceLedgerView } from './FinanceLedgerView.tsx'
import { financeLedger } from './finance-ledger-viewmodel.ts'
import { FinancePendingPanel } from './FinancePendingPanel.tsx'
import { FinancePayrollPanel } from './FinancePayrollPanel.tsx'
import type { FinancePayrollBoard } from './finance-payroll-model.ts'
import { FinanceProjectsView } from './FinanceProjectsView.tsx'
import { financeProjectsView } from './finance-projects-viewmodel.ts'
import type { FinanceProjectFilter } from './finance-projects-model.ts'
import { FinanceWorkbench } from './FinanceWorkbench.tsx'
import { financeQueue } from './finance-queue-viewmodel.ts'
import type { FinanceQueue, FinanceTabId, FinanceWorkItem } from './finance-queue-model.ts'
import type { FinanceBoard, FinanceDetailId } from './model.ts'
import { financeMonths } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './finance-center.module.css'

const TABS: readonly { readonly id: FinanceTabId; readonly label: string }[] = [
  { id: 'home', label: '财务工作台' },
  { id: 'documents', label: '单据台账' },
  { id: 'budget', label: '项目预算与成本' },
  { id: 'expenditure', label: '支出与工资' },
]

const HOME_VIEWS = [
  { id: 'mine', label: '我的工作台' }, { id: 'analysis', label: '财务分析' }, { id: 'flow', label: '业务流程' },
] as const
type HomeView = typeof HOME_VIEWS[number]['id']

const DOCUMENT_VIEWS = [
  { id: 'contracts', label: '合同' },
  { id: 'invoices', label: '发票' },
  { id: 'payments', label: '付款申请' },
  { id: 'expenses', label: '费用报销' },
  { id: 'transfers', label: '发票转让' },
] as const
type DocumentView = typeof DOCUMENT_VIEWS[number]['id']

const BUDGET_VIEWS = [{ id: 'budget', label: '项目预算' }, { id: 'postings', label: '成本过账' }] as const
type BudgetView = typeof BUDGET_VIEWS[number]['id']

const EXPENDITURE_VIEWS = [{ id: 'expenditure', label: '支出统计' }, { id: 'payroll', label: '工资批次' }] as const
type ExpenditureView = typeof EXPENDITURE_VIEWS[number]['id']

const SCOPES: Readonly<Record<FinanceTabId, string>> = {
  home: '待办按经办、审批与复核归属汇总；公司级营收、利润、现金流等指标暂未提供，详见财务分析说明。',
  documents: '合同台账只读核对；发票台账可新建和更新基础信息；付款申请仅对已审批记录提供登记付款；费用报销与发票转让暂未开放记录列表。',
  budget: '按项目查看预算、累计成本、执行率与分类结构；预算支持新增与逐项更新；成本过账明细暂未开放。',
  expenditure: '按所选期间统计已登记支出与已批准待支出；工资批次仅展示安全字段与汇总参考。',
}

function isFinanceTabId(value: string): value is FinanceTabId {
  return TABS.some(item => item.id === value)
}

/** 展示财务工作台、单据台账、项目预算成本与支出工资页签及其子视图。 */
export function FinanceScreen({ board, loading, onDetails, toolbar, expenditure, queue: queueProp, payroll, onAskAssistant,
  access, onRequestWrite }: {
  readonly expenditure?: ExpenditureBoard | undefined
  readonly toolbar?: ReactNode
  readonly board: FinanceBoard
  readonly loading: boolean
  readonly onDetails: (id: FinanceDetailId) => void
  readonly queue?: FinanceQueue | undefined
  readonly payroll?: FinancePayrollBoard | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly access?: PersonalAccess | undefined
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
}) {
  const [tab, setTab] = useState<FinanceTabId>('home')
  const [homeView, setHomeView] = useState<HomeView>('mine')
  const [documentView, setDocumentView] = useState<DocumentView>('contracts')
  const [budgetView, setBudgetView] = useState<BudgetView>('budget')
  const [expenditureView, setExpenditureView] = useState<ExpenditureView>('expenditure')
  const [queueFocus, setQueueFocus] = useState<FinanceWorkItem['kind'] | 'all'>('all')
  const [projectFilter, setProjectFilter] = useState<FinanceProjectFilter>('all')
  const [drillSeq, setDrillSeq] = useState(0)
  const queue = useMemo(() => queueProp ?? financeQueue({
    board, month: financeMonths(new Date()).at(-1) ?? '', mode: 'month', now: new Date(),
  }), [queueProp, board])
  const ledger = useMemo(() => financeLedger(board), [board])
  const projects = useMemo(() => financeProjectsView(board), [board])
  const analysis = useMemo(() => financeAnalysisView(board), [board])
  const openTab = useCallback((next: FinanceTabId) => { setTab(next) }, [])
  const changeTab = useCallback((value: string) => {
    if (!isFinanceTabId(value)) return
    setTab(value)
    setQueueFocus('all')
    setProjectFilter('all')
  }, [])
  const openBudget = useCallback((filter: FinanceProjectFilter) => {
    setTab('budget')
    setBudgetView('budget')
    setQueueFocus('all')
    setProjectFilter(filter)
    setDrillSeq(value => value + 1)
  }, [])
  const drill = useCallback((target: FinanceAnalysisDrill) => {
    if (target === 'pending-payments') {
      setTab('home')
      setHomeView('mine')
      setProjectFilter('all')
      setQueueFocus('payment-pending')
    } else {
      setTab('budget')
      setBudgetView('budget')
      setQueueFocus('all')
      setProjectFilter(target === 'over-budget' ? 'over' : 'incomplete')
    }
    setDrillSeq(value => value + 1)
  }, [])
  const changeHomeView = useCallback((value: string) => {
    if (value === 'mine' || value === 'analysis' || value === 'flow') setHomeView(value)
  }, [])
  const changeDocumentView = useCallback((value: string) => {
    if (value === 'contracts' || value === 'invoices' || value === 'payments' || value === 'expenses' || value === 'transfers') {
      setDocumentView(value)
    }
  }, [])
  const changeBudgetView = useCallback((value: string) => {
    if (value === 'budget' || value === 'postings') setBudgetView(value)
  }, [])
  const changeExpenditureView = useCallback((value: string) => {
    if (value === 'expenditure' || value === 'payroll') setExpenditureView(value)
  }, [])
  const listMode = (tab === 'documents' && documentView !== 'expenses' && documentView !== 'transfers')
    || (tab === 'budget' && budgetView === 'budget')
    || (tab === 'expenditure' && expenditureView === 'payroll')
  const scope = tab === 'home' && homeView === 'flow'
    ? '业务流程只读展示后台已发布图谱，用于理解财务上下游单据关系。'
    : tab === 'home' && homeView === 'analysis'
      ? '合同、发票、付款申请与项目预算成本可下钻明细；公司级营收、利润、现金流、应收账龄与回款率暂未提供。'
      : SCOPES[tab]
  return <>
    <div className={css.heading}>
      <ManagementTabs label="财务工作台信息范围" value={tab} variant="segmented"
        onChange={changeTab} items={TABS} />
      {toolbar}
    </div>
    <div className={`${css.scroll}${listMode ? ` ${css.listScroll}` : ''}`}
      role="tabpanel" aria-label={TABS.find(item => item.id === tab)?.label ?? '财务工作台'} key={tab}>
      <div className={css.subTabsRow}>
        {tab === 'home' && <ManagementTabs label="财务工作台视图" value={homeView} variant="segmented"
          onChange={changeHomeView} items={HOME_VIEWS} />}
        {tab === 'documents' && <ManagementTabs label="单据台账视图" value={documentView} variant="segmented"
          onChange={changeDocumentView} items={DOCUMENT_VIEWS} />}
        {tab === 'budget' && <ManagementTabs label="项目预算与成本视图" value={budgetView} variant="segmented"
          onChange={changeBudgetView} items={BUDGET_VIEWS} />}
        {tab === 'expenditure' && <ManagementTabs label="支出与工资视图" value={expenditureView} variant="segmented"
          onChange={changeExpenditureView} items={EXPENDITURE_VIEWS} />}
      </div>
      <p className={css.scope}>{scope}</p>
      {tab === 'home' && homeView === 'mine' && <FinanceWorkbench key={`queue-${drillSeq}`} queue={queue}
        loading={loading} initialFocus={queueFocus} onDetails={onDetails} onOpenTab={openTab}
        onOpenBudget={openBudget} onAskAssistant={onAskAssistant} access={access} onRequestWrite={onRequestWrite} />}
      {tab === 'home' && homeView === 'analysis' && <FinanceAnalysisView model={analysis}
        onDetails={onDetails} onDrill={drill} />}
      {tab === 'home' && homeView === 'flow' && <RoleBusinessFlow role="finance" />}
      {tab === 'documents' && documentView === 'contracts' && <FinanceLedgerView key="contracts" kind="contract"
        ledger={ledger} loading={loading} onAskAssistant={onAskAssistant} />}
      {tab === 'documents' && documentView === 'invoices' && <FinanceLedgerView key="invoices" kind="invoice"
        ledger={ledger} loading={loading} onAskAssistant={onAskAssistant}
        access={access} onRequestWrite={onRequestWrite} />}
      {tab === 'documents' && documentView === 'payments' && <FinanceLedgerView key="payments" kind="request"
        ledger={ledger} loading={loading} onAskAssistant={onAskAssistant}
        access={access} onRequestWrite={onRequestWrite} />}
      {tab === 'documents' && documentView === 'expenses' && <FinancePendingPanel title="费用报销"
        sourceLabel="费用报销（后台暂未提供明细）"
        description="费用报销明细暂未开放：后台尚未提供可展示的报销记录字段与筛选条件，本页不展示报销记录，也不以推测数据代替。"
        points={['报销单号、申请人、金额、科目与关联项目待后台提供后展示。', '报销提交、财务复核与付款操作暂未开放，当前不提供入口。']} />}
      {tab === 'documents' && documentView === 'transfers' && <FinancePendingPanel title="发票转让"
        sourceLabel="发票转让（后台暂未提供明细）"
        description="发票转让明细暂未开放：后台尚未提供可展示的转让记录字段、状态含义与权限规则，本页不展示转让记录。"
        points={['转出方、关联发票、金额与处理状态待后台提供后展示。', '转让登记与修改操作暂未开放，当前不提供入口。']} />}
      {tab === 'budget' && budgetView === 'budget' && <FinanceProjectsView key={`projects-${drillSeq}`}
        initialFilter={projectFilter} board={projects} loading={loading}
        onAskAssistant={onAskAssistant} access={access} onRequestWrite={onRequestWrite} />}
      {tab === 'budget' && budgetView === 'postings' && <FinancePendingPanel title="成本过账"
        sourceLabel="项目成本过账（后台暂未提供明细）"
        description="成本过账明细暂未开放：按项目查询的成本过账记录尚未提供可展示字段，跨项目汇总也暂未提供；项目成本请先在「项目预算」查看。"
        points={['过账编号、类别、金额、日期与更正状态待后台提供后展示。', '跨项目过账汇总暂未提供，累计成本可在「项目预算」查看。']} />}
      {tab === 'expenditure' && expenditureView === 'expenditure' && (expenditure ? <ExpenditurePanel board={expenditure} />
        : <div className={css.state} role="status">支出数据尚未就绪</div>)}
      {tab === 'expenditure' && expenditureView === 'payroll' && (payroll ? <FinancePayrollPanel board={payroll}
        onAskAssistant={onAskAssistant} />
        : <div className={css.state} role="status">工资批次数据尚未就绪</div>)}
    </div>
  </>
}
