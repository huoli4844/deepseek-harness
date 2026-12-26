/** 人力工作台首页容器：读取待办与节点日历所需的单据、当前员工身份，维护展开状态并交给首页展示组件。 */
import { useCallback, useMemo, useState } from 'react'
import type { PersonalAccess } from '../../shared/personal-identity.ts'
import type { HumanDecisionBoard } from './decision-model.ts'
import type { HrHomeTodoRowsState } from './home-todos-viewmodel.ts'
import type { HrResourceSchema, HrTabId } from './hr-resource-model.ts'
import { beijingDateText } from './hr-workbench-viewmodel.ts'
import { HomeMineView } from './HomeMineView.tsx'
import type { HumanBoard, HumanRecordItem } from './model.ts'
import { useHrHomeRows } from './useHrHomeRows.ts'
import { useHrIdentity } from './useHrIdentity.ts'

/**
 * 加载首页单据队列并组合人力工作台首页。
 * @param props - 看板模型、单据计数、schema、加载/失败状态与跳转回调。
 * @returns 人力工作台首页。
 */
export function HrWorkbenchHome({ board, records, decision, schemaMap, loading, error, onOpen, onOpenView, onOpenRecord,
  onOpenProjects, access }: {
  readonly board: HumanBoard
  readonly records?: readonly HumanRecordItem[] | undefined
  readonly decision?: HumanDecisionBoard | undefined
  readonly schemaMap?: Readonly<Record<string, HrResourceSchema>> | undefined
  readonly loading?: boolean | undefined
  readonly error?: boolean | undefined
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  readonly onOpenView?: ((tab: HrTabId, view: string, status?: string) => void) | undefined
  readonly onOpenRecord?: ((resource: string, keyword?: string) => void) | undefined
  readonly onOpenProjects?: (() => void) | undefined
  /** 当前员工身份读取器；缺省读取同源员工访问上下文，测试可注入桩。 */
  readonly access?: ((signal: AbortSignal) => Promise<PersonalAccess>) | undefined
}) {
  const { rows, statuses, retry } = useHrHomeRows()
  const [expanded, setExpanded] = useState(false)
  const identity = useHrIdentity(access)
  const today = useMemo(() => beijingDateText(), [])
  const toggleExpand = useCallback(() => { setExpanded(value => !value) }, [])
  const todo = useMemo<HrHomeTodoRowsState>(() => ({
    rows, statuses, today, expanded, onToggleExpand: toggleExpand, onRetry: retry,
  }), [rows, statuses, today, expanded, toggleExpand, retry])
  return <HomeMineView board={board} records={records} decision={decision} schemaMap={schemaMap}
    loading={loading} error={error} todo={todo} identity={identity} onOpen={onOpen} onOpenView={onOpenView}
    onOpenRecord={onOpenRecord} onOpenProjects={onOpenProjects} />
}
