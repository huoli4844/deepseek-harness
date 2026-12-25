/** 采购中心业务页签：请购与寻源、订单与交付、供应商；只读台账加受控写操作入口。 */
import { useCallback, useMemo, useState } from 'react'
import type { BusinessWriteAction } from '../../shared/business-write.ts'
import { accessAllows, type PersonalAccess } from '../../shared/personal-identity.ts'
import type { RecordWorkbenchAction, RecordWorkbenchRead } from '../../shared/RecordWorkbench.tsx'
import { RecordWorkbench } from '../../shared/RecordWorkbench.tsx'
import { SegmentedTabs } from '../../shared/SegmentedTabs.tsx'
import type { ProcurementDashboardData } from './dashboard-model.ts'
import type { ProcurementT } from './model.ts'
import type { ProcurementListItem, ProcurementWorkspace } from './procurement-workspace.ts'
import { procurementActionView, PROCUREMENT_WRITE_PERMISSIONS, requisitionCreateAction } from './procurement-write.ts'
import { SupplierInsights } from './SupplierInsights.tsx'
import { emptyScoreFilter, type SupplierScoreFilter } from '../business-modules/supplier-viewmodel.ts'
import { supplierInsights } from './supplier-insights-viewmodel.ts'
import { supplierInsightRecords } from './supplier-insights-source.ts'
import css from './procurement-workspace.module.css'

interface TabProps {
  readonly data: ProcurementDashboardData | undefined
  readonly workspace: ProcurementWorkspace
  readonly t: ProcurementT
  readonly access: PersonalAccess | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onRequestWrite: (action: BusinessWriteAction) => void
}

const SOURCING_TABS = [
  { id: 'requisitions', label: '请购单' },
  { id: 'comparisons', label: '比价单' },
  { id: 'quotations', label: '报价单' },
] as const
const ORDER_TABS = [
  { id: 'orders', label: '采购订单' },
  { id: 'followups', label: '交付跟进' },
] as const
const SUPPLIER_TABS = [
  { id: 'records', label: '供应商档案' },
  { id: 'analysis', label: '供应商分析' },
] as const

function readState(state: 'ready' | 'loading' | 'denied' | 'failure' | undefined): RecordWorkbenchRead {
  return { state: state ?? 'loading' }
}

/** 为采购台账生成详情写操作按钮，复用状态与权限判断。 */
function actionsForKind(kind: 'order' | 'requisition' | 'supplier', byId: ReadonlyMap<string, ProcurementListItem>,
  access: PersonalAccess | undefined, onRequestWrite: (action: BusinessWriteAction) => void) {
  return (item: { readonly id: string }) => {
    const source = byId.get(item.id)
    if (source === undefined) return undefined
    const view = procurementActionView(source, kind, access)
    const actions: RecordWorkbenchAction[] = view.actions.map(entry => ({
      label: entry.label, primary: entry.label === '交付确认' || entry.label === '编辑请购' || entry.label === '编辑供应商',
      onClick: () => { onRequestWrite(entry.action) },
    }))
    return { actions, ...(view.hint === undefined ? {} : { hint: view.hint }) }
  }
}

/** 请购与寻源页签：请购单可新建与编辑，比价单与报价单只读。 */
export function ProcurementSourcingTab({ data, workspace, access, onAskAssistant, onRequestWrite }: Omit<TabProps, 't'>) {
  const [sub, setSub] = useState<'requisitions' | 'comparisons' | 'quotations'>('requisitions')
  const changeSub = useCallback((value: string) => {
    if (value === 'requisitions' || value === 'comparisons' || value === 'quotations') setSub(value)
  }, [])
  const requisitionMap = useMemo(() => new Map(workspace.requisitions.map(item => [item.id, item])), [workspace.requisitions])
  const canCreate = accessAllows(access, PROCUREMENT_WRITE_PERMISSIONS.requisitionCreate)
  const createAction = useMemo(() => requisitionCreateAction(), [])
  return <>
    <SegmentedTabs label="请购与寻源视图" value={sub} onChange={changeSub} items={SOURCING_TABS} />
    {sub === 'requisitions' && <RecordWorkbench key="requisitions" title="请购单" ariaLabel="请购单"
      read={readState(data?.requisitions?.state)} items={workspace.requisitions}
      note="请购单用于核对用途、紧急程度、需求日期与审批状态；提交审批与转订单请按后台流程执行。"
      assistantName="采购助手" assistantPrompts={['汇总这张请购单的关键信息', '核对这张请购单的审批与推进状态']}
      searchPlaceholder="搜索请购单号、用途、申请人或状态…" onAskAssistant={onAskAssistant}
      toolbarActions={[{ label: '新建请购', primary: true, disabled: !canCreate,
        title: canCreate ? undefined : '当前账号未授予请购新建操作权限。',
        onClick: () => { if (canCreate) onRequestWrite(createAction) } }]}
      actionsFor={actionsForKind('requisition', requisitionMap, access, onRequestWrite)} />}
    {sub === 'comparisons' && <RecordWorkbench key="comparisons" title="比价单" ariaLabel="比价单"
      read={readState(data?.comparisons?.state)} items={workspace.comparisons}
      note="只读视图：比价单用于核对关联请购与选定供应商；发起比价、维护报价与选定结果请回到寻源流程。"
      assistantName="采购助手" assistantPrompts={['汇总这张比价单的关键信息', '核对这张比价单的关联请购与选定供应商']}
      searchPlaceholder="搜索比价单号、关联请购或供应商…" onAskAssistant={onAskAssistant} />}
    {sub === 'quotations' && <RecordWorkbench key="quotations" title="报价单" ariaLabel="报价单"
      read={readState(data?.quotations?.state)} items={workspace.quotations}
      note="只读视图：报价单列表接口已就绪，但逐行字段 Schema 尚未确认（B 类），当前仅展示记录标识，不展示报价金额、供应商或状态。"
      assistantName="采购助手" assistantPrompts={['汇总这张报价单的关键信息', '核对这张报价单的关联比价与报价状态']}
      searchPlaceholder="搜索报价单记录标识…" onAskAssistant={onAskAssistant} />}
  </>
}

/** 交付跟进 B 类说明：逐行 Schema 未确认前不渲染虚构记录，写入口仍保留在订单详情。 */
function FollowupsNotice() {
  return <section className={css.schemaNotice} aria-label="交付跟进记录">
    <h2>交付跟进记录</h2>
    <p>交付跟进读取接口已发布，但响应仅声明列表与总数，逐行字段 Schema 尚未确认（B 类）。</p>
    <p>在逐行字段确认前，本页不展示虚构的跟进记录；需要新增跟进时，请在「采购订单」子页签选择订单并在详情中使用「新增跟进」。</p>
  </section>
}

/** 订单与交付页签：订单台账提供交付确认与新增跟进入口，交付跟进展示 B 类说明。 */
export function ProcurementOrdersTab({ data, workspace, access, onAskAssistant, onRequestWrite }: Omit<TabProps, 't'>) {
  const [sub, setSub] = useState<'orders' | 'followups'>('orders')
  const changeSub = useCallback((value: string) => {
    if (value === 'orders' || value === 'followups') setSub(value)
  }, [])
  const orderMap = useMemo(() => new Map(workspace.orders.map(item => [item.id, item])), [workspace.orders])
  const read = data?.orders?.state === 'denied' || data?.details?.state === 'denied' ? 'denied'
    : data?.orders?.state === 'failure' || data?.details?.state === 'failure' ? 'failure'
      : data?.orders?.state === undefined ? 'loading' : data.orders.state
  return <>
    <SegmentedTabs label="订单与交付视图" value={sub} onChange={changeSub} items={ORDER_TABS} />
    {sub === 'orders' && <RecordWorkbench key="orders" title="采购订单" ariaLabel="采购订单"
      read={readState(read)} items={workspace.orders}
      note="订单台账用于核对供应商、交期、金额与明细；交付确认与跟进记录提交后由后台校验状态并刷新。"
      assistantName="采购助手" assistantPrompts={['汇总这张采购订单的交付进展', '列出这张采购订单的交付风险与跟进要点']}
      searchPlaceholder="搜索订单编码、供应商、买手或状态…" onAskAssistant={onAskAssistant}
      actionsFor={actionsForKind('order', orderMap, access, onRequestWrite)} />}
    {sub === 'followups' && <FollowupsNotice />}
  </>
}

/** 供应商页签：档案列表与供应商分析图表共用同一份完整档案快照。 */
export function ProcurementSuppliersTab({ data, workspace, access, onAskAssistant, onRequestWrite }: Omit<TabProps, 't'>) {
  const [sub, setSub] = useState<'records' | 'analysis'>('records')
  const [filter, setFilter] = useState<SupplierScoreFilter>(emptyScoreFilter)
  const changeSub = useCallback((value: string) => {
    if (value === 'records' || value === 'analysis') setSub(value)
  }, [])
  const supplierRecords = useMemo(() => supplierInsightRecords(data?.suppliers), [data?.suppliers])
  const insights = useMemo(() => supplierInsights(supplierRecords, filter), [supplierRecords, filter])
  const supplierMap = useMemo(() => new Map(workspace.suppliers.map(item => [item.id, item])), [workspace.suppliers])
  return <>
    <SegmentedTabs label="供应商视图" value={sub} onChange={changeSub} items={SUPPLIER_TABS} />
    {sub === 'records' && <RecordWorkbench key="suppliers" title="供应商档案" ariaLabel="供应商档案"
      read={readState(data?.suppliers?.state)} items={workspace.suppliers}
      note="供应商档案用于核对准入状态、评分、联系人与付款条件；档案修改需二次确认，提交成功后自动重新读取采购数据。"
      assistantName="采购助手" assistantPrompts={['汇总这家供应商的档案与评分要点', '核对这家供应商的准入状态与联系人信息']}
      searchPlaceholder="搜索供应商名称、编码、联系人、负责人或准入状态…" onAskAssistant={onAskAssistant}
      actionsFor={actionsForKind('supplier', supplierMap, access, onRequestWrite)} />}
    {sub === 'analysis' && <div className={css.analysisScroll}><SupplierInsights model={insights} filter={filter} onFilter={setFilter} /></div>}
  </>
}
