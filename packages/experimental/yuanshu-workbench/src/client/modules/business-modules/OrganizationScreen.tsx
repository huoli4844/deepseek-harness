/** 组织架构页面：人员按部门归入左侧树，右侧展示所选成员画像与资料。 */
import { useEffect, useMemo, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import { OrganizationTree } from './OrganizationTree.tsx'
import { OrganizationStatsPanel } from './OrganizationStatsPanel.tsx'
import { OrganizationMemberProfile } from './OrganizationMemberProfile.tsx'
import { OrganizationMemberDeleteDialog, OrganizationMemberDialog } from './OrganizationMemberDialog.tsx'
import type { DepartmentNode } from './organization-model.ts'
import type { OrganizationRequestError } from './use-organization.ts'
import { useOrganization, useOrganizationWrite } from './use-organization.ts'
import { groupOrganizationMembers } from './organization-viewmodel.ts'
import { loadMemberPositions, type MemberPosition } from './organization-portrait-api.ts'
import css from './organization.module.css'

/** 递归统计部门总数。 */
function countDepartments(nodes: readonly DepartmentNode[]): number {
  return nodes.reduce((sum, node) => sum + 1 + countDepartments(node.children), 0)
}

function collectDepartmentNames(nodes: readonly DepartmentNode[], out: Map<number, string>): void {
  for (const node of nodes) { out.set(node.id, node.name); collectDepartmentNames(node.children, out) }
}

function errorCopy(t: WorkbenchT, kind: OrganizationRequestError): string {
  if (kind === 'login') return t('organization.login')
  if (kind === 'denied') return t('organization.denied')
  return t('organization.treeError')
}

/** 渲染组织树、人员画像及原有编辑删除确认流程。 */
export function OrganizationScreen({ t }: { readonly t: WorkbenchT }) {
  const organization = useOrganization()
  const write = useOrganizationWrite(organization.retryTree)
  const [selectedId, setSelectedId] = useState<number>()
  const [positions, setPositions] = useState<readonly MemberPosition[]>()
  const [positionError, setPositionError] = useState(false)
  useEffect(() => {
    if (selectedId === undefined) return
    const controller = new AbortController()
    void loadMemberPositions(selectedId, controller.signal).then((items) => {
      if (!controller.signal.aborted) { setPositions(items); setPositionError(false) }
    }, () => { if (!controller.signal.aborted) { setPositions([]); setPositionError(true) } })
    return () => { controller.abort() }
  }, [selectedId])
  const tree = organization.tree
  const names = useMemo(() => {
    const map = new Map<number, string>()
    collectDepartmentNames(tree?.departments ?? [], map)
    return map
  }, [tree])
  const groups = useMemo(() => groupOrganizationMembers(tree?.departments ?? [], tree?.members ?? []), [tree])
  const selected = tree?.members.find(member => member.id === selectedId)
  const departmentName = selected === undefined ? ''
    : names.get(selected.departmentId) ?? t('organization.unassigned')
  return <div className={css.screen}>
    <OrganizationStatsPanel stats={tree?.stats ?? { active: 0, inactive: 0, roles: [], monthly: [], tenure: [] }}
      departmentCount={countDepartments(tree?.departments ?? [])} unassignedCount={tree?.unassignedCount ?? 0} t={t} />
    <div className={css.layout}>
      <aside className={css.treePane} aria-label={t('organization.treeLabel')}>
        <div className={css.paneHeader}>{t('organization.treeLabel')}</div>
        {tree === undefined
          ? <p className={css.paneState} role={organization.treeError === undefined ? 'status' : 'alert'}>
            {organization.treeError === undefined ? t('organization.loading') : errorCopy(t, organization.treeError)}
            {organization.treeError !== undefined && <button type="button" className={css.linkButton}
              onClick={organization.retryTree}>{t('organization.retry')}</button>}
          </p>
          : <OrganizationTree nodes={tree.departments} groups={groups} selectedMemberId={selectedId}
            t={t} onSelectMember={(member) => { setPositions(undefined); setPositionError(false); setSelectedId(member.id) }} />}
      </aside>
      <OrganizationMemberProfile member={selected} department={departmentName} positions={positions}
        positionError={positionError} t={t} pending={write.pending}
        onEdit={write.startEdit} onDelete={write.startDelete} />
    </div>
    {write.outcome !== undefined && write.outcome.kind !== 'error' && <p className={css.writeNotice} role="status">
      {t(write.outcome.kind === 'saved' ? 'organization.saved' : 'organization.deleted')}
      <button type="button" className={css.linkButton} onClick={write.dismissOutcome}>{t('organization.closeNotice')}</button>
    </p>}
    {write.editing !== undefined && <OrganizationMemberDialog key={write.editing.id} member={write.editing}
      departmentName={names.get(write.editing.departmentId) ?? t('organization.unassigned')}
      roles={write.roles} rolesError={write.rolesError} onRetryRoles={write.retryRoles}
      pending={write.pending} error={write.outcome?.kind === 'error' ? write.outcome.error : undefined}
      t={t} onSave={(draft) => { if (write.editing !== undefined) write.save(write.editing, draft) }}
      onClose={write.close} />}
    {write.deleting !== undefined && <OrganizationMemberDeleteDialog member={write.deleting}
      pending={write.pending} error={write.outcome?.kind === 'error' ? write.outcome.error : undefined}
      t={t} onDelete={() => { if (write.deleting !== undefined) write.remove(write.deleting) }}
      onClose={write.close} />}
  </div>
}
