/** 物资中心业务页签：库存台账、到货与验收、盘点与差异；只读列表加受控写操作入口与能力边界说明。 */
import { useCallback, useMemo, useState } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialSnapshot } from './model.ts'
import type { MaterialListItem, MaterialWorkspace } from './material-workspace.ts'
import type { MaterialJump } from './material-ledger.ts'
import { materialActionView } from './material-write.ts'
import { materialDiffView } from './material-boundary.ts'
import { MaterialLedger, type MaterialLedgerItemActions, type MaterialLedgerRead } from './MaterialLedger.tsx'
import { MaterialArrivalReviewNotice, MaterialDiffNotice } from './MaterialBoundary.tsx'

interface TabProps {
  readonly snapshot: MaterialSnapshot | undefined
  readonly workspace: MaterialWorkspace
  readonly t: WorkbenchT
  readonly access: PersonalAccess | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onRequestWrite: (action: BusinessWriteAction) => void
  readonly jump?: MaterialJump | undefined
}

const INVENTORY_TABS = [
  { id: 'inventory', label: '库存台账' },
  { id: 'materials', label: '物料档案' },
] as const
const ARRIVAL_TABS = [
  { id: 'records', label: '到货记录' },
  { id: 'review', label: '评审与结算' },
] as const
const STOCK_CHECK_TABS = [
  { id: 'checks', label: '盘点单' },
  { id: 'diff', label: '差异明细' },
] as const
const ARRIVAL_STAGE_LABELS = { pending: '待收货', done: '已收货' } as const
const CHECK_STAGE_LABELS = { pending: '待盘点', done: '已结束' } as const

/** 将快照来源状态转换为台账可识别状态。 */
function readState(snapshot: MaterialSnapshot | undefined, resource: keyof MaterialSnapshot): MaterialLedgerRead {
  const read = snapshot?.[resource]
  return { state: read?.state ?? 'loading' }
}

/** 为到货或盘点台账生成详情与行内动作，复用业务状态与权限判断。 */
function detailActionsFor(kind: 'arrival' | 'stock-check', byId: ReadonlyMap<string, MaterialListItem>,
  access: PersonalAccess | undefined, onRequestWrite: (action: BusinessWriteAction) => void) {
  return (item: MaterialListItem): MaterialLedgerItemActions | undefined => {
    const source = byId.get(item.id)
    if (source === undefined) return undefined
    const view = materialActionView(source, access, kind)
    const label = kind === 'arrival' ? '确认收货' : '完成盘点'
    const actions = view.action === undefined ? [] : [{
      label, primary: true,
      onClick: () => { onRequestWrite(view.action as BusinessWriteAction) },
    }]
    return { actions, ...(view.hint === undefined ? {} : { hint: view.hint }) }
  }
}

/** 库存台账与物料档案页签：只读查询，记录内部滚动。 */
export function MaterialInventoryTab({ snapshot, workspace, jump, onAskAssistant }: Omit<TabProps, 't' | 'access' | 'onRequestWrite'>) {
  const [sub, setSub] = useState<'inventory' | 'materials'>(jump?.sub === 'materials' ? 'materials' : 'inventory')
  const changeSub = useCallback((value: string) => {
    if (value === 'inventory' || value === 'materials') setSub(value)
  }, [])
  return <>
    <ManagementTabs label="库存台账视图" value={sub} variant="segmented" onChange={changeSub} items={INVENTORY_TABS} />
    {sub === 'inventory' && <MaterialLedger key="inventory" title="库存台账" ariaLabel="库存台账"
      read={readState(snapshot, 'inventory')} items={workspace.inventory}
      note="只读视图：库存数量、可用量、冻结量和库位来自库存台账；入库、出库与领用流水暂未开放。"
      assistantName="物资助手" assistantPrompts={['汇总这条库存记录的关键信息', '核对这条库存是否存在数量或库位风险']}
      searchPlaceholder="搜索物料、仓库、库位或批次…" onAskAssistant={onAskAssistant} focus={jump?.focus} />}
    {sub === 'materials' && <MaterialLedger key="materials" title="物料档案" ariaLabel="物料档案"
      read={readState(snapshot, 'materials')} items={workspace.materials}
      note="只读视图：物料档案用于核对编码、规格、单位、分类与安全库存配置；新增或修改档案请回到物料管理流程。"
      assistantName="物资助手" assistantPrompts={['汇总这个物料档案的关键属性', '核对该物料的单位与安全库存配置']}
      searchPlaceholder="搜索物料编码、名称、分类或单位…" onAskAssistant={onAskAssistant} focus={jump?.focus} />}
  </>
}

/** 到货与验收页签：到货记录保留确认收货入口；评审与结算按能力边界说明暂未开放。 */
export function MaterialArrivalsTab({ snapshot, workspace, access, jump, onAskAssistant, onRequestWrite }: Omit<TabProps, 't'>) {
  const [sub, setSub] = useState<'records' | 'review'>(jump?.sub === 'review' ? 'review' : 'records')
  const changeSub = useCallback((value: string) => {
    if (value === 'records' || value === 'review') setSub(value)
  }, [])
  const byId = useMemo(() => new Map(workspace.arrivals.map(item => [item.id, item])), [workspace.arrivals])
  return <>
    <ManagementTabs label="到货与验收视图" value={sub} variant="segmented" onChange={changeSub} items={ARRIVAL_TABS} />
    {sub === 'records' && <MaterialLedger key="arrivals" title="到货记录" ariaLabel="到货记录"
      read={readState(snapshot, 'arrivals')} items={workspace.arrivals}
      note="未记录收货时间的到货单可在此确认收货；检验判定与不合格处置请回到对应业务单据办理。"
      assistantName="物资助手" assistantPrompts={['汇总这批到货的收货状态', '核对该到货关联的采购单与检验状态']}
      searchPlaceholder="搜索到货单、物料、批次、采购单或供应商…" onAskAssistant={onAskAssistant}
      stageLabels={ARRIVAL_STAGE_LABELS} initialStage={jump?.stage} focus={jump?.focus}
      actionsFor={detailActionsFor('arrival', byId, access, onRequestWrite)} />}
    {sub === 'review' && <MaterialArrivalReviewNotice />}
  </>
}

/** 盘点与差异页签：盘点单保留完成盘点入口；差异明细展示盘点单级差异汇总与能力边界。 */
export function MaterialStockChecksTab({ snapshot, workspace, access, jump, onAskAssistant, onRequestWrite }: Omit<TabProps, 't'>) {
  const [sub, setSub] = useState<'checks' | 'diff'>(jump?.sub === 'diff' ? 'diff' : 'checks')
  const changeSub = useCallback((value: string) => {
    if (value === 'checks' || value === 'diff') setSub(value)
  }, [])
  const byId = useMemo(() => new Map(workspace.stockChecks.map(item => [item.id, item])), [workspace.stockChecks])
  const diffView = useMemo(() => materialDiffView(snapshot?.['stock-checks']), [snapshot])
  return <>
    <ManagementTabs label="盘点与差异视图" value={sub} variant="segmented" onChange={changeSub} items={STOCK_CHECK_TABS} />
    {sub === 'checks' && <MaterialLedger key="checks" title="盘点单" ariaLabel="盘点单"
      read={readState(snapshot, 'stock-checks')} items={workspace.stockChecks}
      note="未填写实际日期且未结束的盘点单可在此完成；盘点差异汇总见「差异明细」子页签。"
      assistantName="物资助手" assistantPrompts={['汇总这张盘点单的执行状态', '列出这张盘点单完成前需要核对的项']}
      searchPlaceholder="搜索盘点单号、仓库、负责人或状态…" onAskAssistant={onAskAssistant}
      stageLabels={CHECK_STAGE_LABELS} initialStage={jump?.stage} focus={jump?.focus}
      actionsFor={detailActionsFor('stock-check', byId, access, onRequestWrite)} />}
    {sub === 'diff' && <MaterialDiffNotice view={diffView} />}
  </>
}
