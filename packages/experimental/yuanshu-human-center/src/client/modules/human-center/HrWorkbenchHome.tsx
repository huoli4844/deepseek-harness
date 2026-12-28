/** 人力工作台首页容器：读取待办与节点日历所需的单据、当前员工身份，维护展开状态并交给首页展示组件。 */
import { useCallback, useMemo, useState } from 'react'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HumanDecisionBoard } from './decision-model.ts'
import type { HrHomeTodoRowsState } from './home-todos-viewmodel.ts'
import type { HrResourceSchema, HrTabId } from './hr-resource-model.ts'
import { beijingDateText } from './hr-workbench-viewmodel.ts'
import { HomeMineView } from './HomeMineView.tsx'
import type { HumanBoard, HumanRecordItem } from './model.ts'
import { useHrHomeRows } from './useHrHomeRows.ts'
import { useHrIdentity } from './useHrIdentity.ts'
import { updateHrRecord } from './hr-resource-source.ts'
import type { HrTodoArchiveEntry, HrTodoArchiveResult } from './home-todos-archive.ts'
import type { HumanRoleStats } from './role-stats-source.ts'

/**
 * 加载首页单据队列并组合人力工作台首页。
 * @param props - 看板模型、单据计数、schema、加载/失败状态与跳转回调。
 * @returns 人力工作台首页。
 */
export function HrWorkbenchHome({ board, records, decision, schemaMap, schemaLoading = false, loading, error, onOpen,
  onOpenView, onOpenRecord, onOpenProjects, access, roleStats, onOpenEmployee, onDataChanged }: {
  readonly board: HumanBoard
  readonly records?: readonly HumanRecordItem[] | undefined
  readonly decision?: HumanDecisionBoard | undefined
  readonly schemaMap?: Readonly<Record<string, HrResourceSchema>> | undefined
  /** 字段契约仍在读取时为 true；待办与节点日历先展示读取中，避免把已办结单据误判为未办结。 */
  readonly schemaLoading?: boolean | undefined
  readonly loading?: boolean | undefined
  readonly error?: boolean | undefined
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  readonly onOpenView?: ((tab: HrTabId, view: string, status?: string) => void) | undefined
  readonly onOpenRecord?: ((resource: string, keyword?: string, recordId?: number | string) => void) | undefined
  readonly onOpenProjects?: (() => void) | undefined
  /** 当前员工身份读取器；缺省读取同源员工访问上下文，测试可注入桩。 */
  readonly access?: ((signal: AbortSignal) => Promise<PersonalAccess>) | undefined
  /** 组织成员角色统计，附带成员档案用于显示当前员工姓名与角色。 */
  readonly roleStats?: HumanRoleStats | undefined
  /** 打开员工 360；可携带员工主档标识。 */
  readonly onOpenEmployee?: ((employeeKey?: string) => void) | undefined
  /** 快捷办理保存成功后刷新生命周期概览与单据计数。 */
  readonly onDataChanged?: (() => void) | undefined
}) {
  const { rows, statuses, retry } = useHrHomeRows()
  const [expanded, setExpanded] = useState(false)
  const identity = useHrIdentity(access)
  const today = useMemo(() => beijingDateText(), [])
  const toggleExpand = useCallback(() => { setExpanded(value => !value) }, [])
  const todo = useMemo<HrHomeTodoRowsState>(() => ({
    rows, statuses, today, expanded, onToggleExpand: toggleExpand, onRetry: retry,
  }), [rows, statuses, today, expanded, toggleExpand, retry])
  const statusAction = useCallback(async (resource: string, recordId: string, field: string, value: string) => {
    await updateHrRecord(resource, recordId, { [field]: value }, AbortSignal.timeout(30_000))
    retry()
  }, [retry])
  const claim = useCallback(async (resource: string, recordId: string, field: string, userId: number) => {
    await updateHrRecord(resource, recordId, { [field]: userId }, AbortSignal.timeout(30_000))
    retry()
  }, [retry])
  const batchArchive = useCallback(async (entries: readonly HrTodoArchiveEntry[]): Promise<HrTodoArchiveResult> => {
    const failed: { title: string; message: string }[] = []
    let succeeded = 0
    for (const entry of entries) {
      try {
        await updateHrRecord(entry.resource, entry.recordId, { [entry.field]: entry.value }, AbortSignal.timeout(30_000))
        succeeded += 1
      } catch (error) {
        failed.push({
          title: entry.title,
          message: error instanceof Error && error.message.trim() !== '' ? error.message : '更新失败',
        })
      }
    }
    if (succeeded > 0) retry()
    return { succeeded, failed }
  }, [retry])
  const quickSaved = useCallback(() => { retry(); onDataChanged?.() }, [retry, onDataChanged])
  return <HomeMineView board={board} records={records} decision={decision} schemaMap={schemaMap}
    schemaLoading={schemaLoading} loading={loading} error={error} todo={todo} identity={identity} roleStats={roleStats}
    onOpen={onOpen} onOpenView={onOpenView} onOpenRecord={onOpenRecord}
    onOpenProjects={onOpenProjects} onStatusAction={statusAction} onClaim={claim}
    onBatchArchive={batchArchive} onOpenEmployee={onOpenEmployee} onQuickSaved={quickSaved} />
}
