/** 组织与编制业务域容器：读取组织树、岗位、职级并组合统一三层页面骨架与薪酬带宽台账。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Ref } from 'react'
import { HrDomainPage } from './HrDomainPage.tsx'
import type { HrDomainSection, HrDomainView } from './HrDomainPage.tsx'
import { HrOrgCatalogView } from './HrOrgCatalogView.tsx'
import { HrOrgOverview } from './HrOrgOverview.tsx'
import { HrOrgTreeView } from './HrOrgTreeView.tsx'
import { HrReferenceAuditView } from './HrReferenceAuditView.tsx'
import { fetchHrOrgSnapshot, moveHrOrgMember, createHrOrgPosition, updateHrOrgPosition } from './hr-org-source.ts'
import { orgOverview } from './hr-org-viewmodel.ts'
import type { HrOrgPositionDraft, HrOrgSnapshot, HrOrgTarget } from './hr-org-model.ts'
import type { HrResourceGroup, HrResourceSchema } from './hr-resource-model.ts'

const ORG_TREE_VIEW = 'view:org-tree'
const ORG_CATALOG_VIEW = 'view:org-catalog'
const ORG_AUDIT_VIEW = 'view:reference-audit'

/**
 * 展示组织与编制域的阶段总览、组织树/岗位与职级办理视图和岗位薪酬带宽台账。
 * @param props - 业务域定义、分区/台账状态、受控视图与组织树状态、schema 与助手回调。
 * @returns 组织与编制业务域页面。
 */
export function HrOrganizationDomain({ group, section, onSectionChange, resource, onResourceChange,
  schemaMap, onAskAssistant, ledgerKeyword, ledgerNonce, activeView: controlledView, onActiveViewChange,
  selectedDepartmentId: controlledDepartmentId, onSelectedDepartmentChange,
  collapsedDepartmentIds, onCollapsedDepartmentIdsChange, contentScrollRef }: {
  readonly group: HrResourceGroup
  readonly section: HrDomainSection
  readonly onSectionChange: (value: string) => void
  readonly resource: string
  readonly onResourceChange: (resource: string) => void
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly ledgerKeyword?: string | undefined
  readonly ledgerNonce?: number | undefined
  readonly activeView?: string | undefined
  readonly onActiveViewChange?: ((value: string) => void) | undefined
  readonly selectedDepartmentId?: number | undefined
  readonly onSelectedDepartmentChange?: ((departmentId: number) => void) | undefined
  readonly collapsedDepartmentIds?: ReadonlySet<number> | undefined
  readonly onCollapsedDepartmentIdsChange?: ((value: ReadonlySet<number>) => void) | undefined
  readonly contentScrollRef?: Ref<HTMLDivElement> | undefined
}) {
  const [snapshot, setSnapshot] = useState<HrOrgSnapshot>()
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [localView, setLocalView] = useState(ORG_TREE_VIEW)
  const [localDepartmentId, setLocalDepartmentId] = useState<number>()
  const activeView = controlledView ?? localView
  const selectedDepartmentId = controlledDepartmentId ?? localDepartmentId
  const changeView = useCallback((value: string) => {
    if (onActiveViewChange !== undefined) onActiveViewChange(value)
    else setLocalView(value)
  }, [onActiveViewChange])
  const selectDepartment = useCallback((departmentId: number) => {
    if (onSelectedDepartmentChange !== undefined) onSelectedDepartmentChange(departmentId)
    else setLocalDepartmentId(departmentId)
  }, [onSelectedDepartmentChange])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setFailed(false)
    void fetchHrOrgSnapshot(controller.signal).then((value) => {
      if (!controller.signal.aborted) setSnapshot(value)
    }).catch(() => {
      if (controller.signal.aborted) return
      setSnapshot(undefined)
      setFailed(true)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => { controller.abort() }
  }, [attempt])
  const reload = useCallback(() => { setAttempt(value => value + 1) }, [])
  const openTarget = useCallback((target: HrOrgTarget) => {
    if (target === 'ledger') { onSectionChange('ledger'); return }
    changeView(target === 'org-tree' ? ORG_TREE_VIEW : ORG_CATALOG_VIEW)
    onSectionChange('views')
  }, [onSectionChange, changeView])
  const openDepartment = useCallback((departmentId: number) => {
    selectDepartment(departmentId)
    changeView(ORG_TREE_VIEW)
    onSectionChange('views')
  }, [onSectionChange, selectDepartment, changeView])
  const openLedger = useCallback(() => { onSectionChange('ledger') }, [onSectionChange])
  const moveMember = useCallback(async (memberId: number, departmentId: number): Promise<void> => {
    await moveHrOrgMember(memberId, departmentId, AbortSignal.timeout(15_000))
    // 提交成功后先更新本地快照，让成员立即出现在目标部门；下次刷新仍以后台数据为准。
    setSnapshot((previous) => {
      if (previous === undefined || previous.organization.state !== 'ready') return previous
      const tree = previous.organization.data
      const members = tree.members.map(member => member.id === memberId ? { ...member, departmentId } : member)
      const unassignedCount = members.filter(member => member.departmentId === 0).length
      return {
        ...previous,
        organization: { ...previous.organization, data: { ...tree, members, unassignedCount } },
      }
    })
  }, [])
  const createPosition = useCallback(async (draft: HrOrgPositionDraft): Promise<void> => {
    await createHrOrgPosition(draft, AbortSignal.timeout(15_000))
  }, [])
  const updatePosition = useCallback(async (id: string, draft: HrOrgPositionDraft): Promise<void> => {
    await updateHrOrgPosition(id, draft, AbortSignal.timeout(15_000))
  }, [])
  const model = useMemo(() => snapshot === undefined ? undefined : orgOverview(snapshot), [snapshot])
  const viewLoading = loading && snapshot === undefined
  const overview = <HrOrgOverview model={model} loading={loading} failed={failed} onRetry={reload}
    onOpenTarget={openTarget} onOpenDepartment={openDepartment} />
  const views: readonly HrDomainView[] = [
    {
      id: ORG_TREE_VIEW,
      label: '组织树',
      content: <HrOrgTreeView organization={snapshot?.organization} loading={viewLoading} failed={failed}
        reload={reload} selectedDepartmentId={selectedDepartmentId} onSelectDepartment={selectDepartment}
        collapsedIds={collapsedDepartmentIds} onCollapsedIdsChange={onCollapsedDepartmentIdsChange}
        onMoveMember={moveMember} />,
    },
    {
      id: ORG_CATALOG_VIEW,
      label: '岗位与职级',
      content: <HrOrgCatalogView snapshot={snapshot} loading={viewLoading} failed={failed}
        reload={reload} onOpenLedger={openLedger}
        onCreatePosition={createPosition} onUpdatePosition={updatePosition} />,
    },
    {
      id: ORG_AUDIT_VIEW,
      label: '引用对账',
      content: <HrReferenceAuditView />,
    },
  ]
  return <HrDomainPage group={group} section={section} onSectionChange={onSectionChange}
    overview={overview} views={views} activeView={activeView} onActiveViewChange={changeView}
    resource={resource} onResourceChange={onResourceChange} schemaMap={schemaMap}
    onAskAssistant={onAskAssistant} ledgerKeyword={ledgerKeyword} ledgerNonce={ledgerNonce}
    contentScrollRef={contentScrollRef} />
}
