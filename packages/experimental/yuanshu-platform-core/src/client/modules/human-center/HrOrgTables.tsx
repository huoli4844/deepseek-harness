/** 组织与编制数据表格容器：维护列排序并复用统一档案表格展示部门、成员、岗位与职级。 */
import { useCallback, useMemo, useState } from 'react'
import type { HTMLAttributes } from 'react'
import { ArchiveTable } from '../../shared/ArchiveTable.tsx'
import type { ArchiveColumn, ArchiveSort } from '../../shared/ArchiveTable.tsx'
import derivedCss from './hr-derived-views.module.css'
import {
  orgDepartmentTableRows,
  orgJobGradeTableRows,
  orgMemberTableRows,
  orgPositionTableRows,
  toggleOrgSort,
} from './hr-org-viewmodel.ts'
import type {
  HrOrgDepartmentRow,
  HrOrgJobGrade,
  HrOrgMemberRow,
  HrOrgPosition,
} from './hr-org-model.ts'

const DEPARTMENT_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'name', label: '部门', width: 180 },
  { key: 'leader', label: '负责人', width: 110 },
  { key: 'activeDirect', label: '本级启用', width: 92 },
  { key: 'activeTotal', label: '含下级启用', width: 100 },
  { key: 'childCount', label: '下级部门', width: 92 },
  { key: 'code', label: '编码', width: 120 },
]

const MEMBER_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'name', label: '姓名', width: 130 },
  { key: 'username', label: '账号', width: 140 },
  { key: 'roles', label: '角色', width: 220 },
  { key: 'status', label: '状态', width: 104 },
  { key: 'created', label: '账号创建', width: 130 },
]

const POSITION_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'name', label: '岗位名称', width: 170 },
  { key: 'code', label: '编码', width: 120 },
  { key: 'sequence', label: '序号', width: 90 },
  { key: 'description', label: '职责说明', width: 320 },
]

const JOB_GRADE_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'name', label: '职级名称', width: 160 },
  { key: 'code', label: '编码', width: 120 },
  { key: 'rankOrder', label: '等级顺序', width: 104 },
  { key: 'description', label: '说明', width: 300 },
]

/**
 * 展示一级部门汇总表，支持排序并在操作列进入对应部门组织树。
 * @param props - 部门行与查看部门回调。
 * @returns 部门表格。
 */
export function HrOrgDepartmentTable({ rows, onOpen }: {
  readonly rows: readonly HrOrgDepartmentRow[]
  readonly onOpen: (departmentId: number) => void
}) {
  const [sort, setSort] = useState<ArchiveSort>({ key: 'name', direction: 'asc' })
  const onSort = useCallback((key: string) => { setSort(previous => toggleOrgSort(previous, key)) }, [])
  const tableRows = useMemo(() => orgDepartmentTableRows(rows, sort), [rows, sort])
  const renderActions = useCallback((key: number | string) => {
    const departmentId = typeof key === 'number' ? key : Number(key)
    return <button type="button" className={derivedCss.actionButton} title="在组织树中查看该部门"
      aria-label="在组织树中查看该部门" onClick={() => { onOpen(departmentId) }}>查看</button>
  }, [onOpen])
  return <ArchiveTable columns={DEPARTMENT_COLUMNS} rows={tableRows} sort={sort} onSort={onSort}
    actionsLabel="操作" renderActions={renderActions} />
}

/**
 * 展示部门直属成员列表，支持按列排序；提供调整部门回调时附带行级调整入口与拖拽属性。
 * @param props - 成员展示行、调整部门回调与行交互属性。
 * @returns 成员表格。
 */
export function HrOrgMemberTable({ rows, onAdjust, rowProps }: {
  readonly rows: readonly HrOrgMemberRow[]
  readonly onAdjust?: ((memberId: number) => void) | undefined
  readonly rowProps?: ((memberId: number) => HTMLAttributes<HTMLTableRowElement>) | undefined
}) {
  const [sort, setSort] = useState<ArchiveSort>({ key: 'name', direction: 'asc' })
  const onSort = useCallback((key: string) => { setSort(previous => toggleOrgSort(previous, key)) }, [])
  const tableRows = useMemo(() => orgMemberTableRows(rows, sort), [rows, sort])
  const renderActions = useCallback((key: number | string) => {
    const memberId = typeof key === 'number' ? key : Number(key)
    const name = rows.find(row => row.id === memberId)?.name ?? '成员'
    return <button type="button" className={derivedCss.actionButton} aria-label={`调整${name}的部门`}
      onClick={() => { onAdjust?.(memberId) }}>调整部门</button>
  }, [onAdjust, rows])
  const archiveRowProps = useMemo(() => rowProps === undefined ? undefined
    : (key: number | string) => rowProps(typeof key === 'number' ? key : Number(key)), [rowProps])
  return <ArchiveTable columns={MEMBER_COLUMNS} rows={tableRows} sort={sort} onSort={onSort}
    {...(onAdjust === undefined ? {} : { actionsLabel: '操作', renderActions })}
    rowProps={archiveRowProps} />
}

/**
 * 展示标准岗位目录，支持按列排序。
 * @param props - 岗位列表。
 * @returns 岗位表格。
 */
export function HrOrgPositionTable({ positions }: { readonly positions: readonly HrOrgPosition[] }) {
  const [sort, setSort] = useState<ArchiveSort>({ key: 'name', direction: 'asc' })
  const onSort = useCallback((key: string) => { setSort(previous => toggleOrgSort(previous, key)) }, [])
  const tableRows = useMemo(() => orgPositionTableRows(positions, sort), [positions, sort])
  return <ArchiveTable columns={POSITION_COLUMNS} rows={tableRows} sort={sort} onSort={onSort} />
}

/**
 * 展示职级目录，默认按等级顺序排序。
 * @param props - 职级列表。
 * @returns 职级表格。
 */
export function HrOrgJobGradeTable({ grades }: { readonly grades: readonly HrOrgJobGrade[] }) {
  const [sort, setSort] = useState<ArchiveSort>({ key: 'rankOrder', direction: 'asc' })
  const onSort = useCallback((key: string) => { setSort(previous => toggleOrgSort(previous, key)) }, [])
  const tableRows = useMemo(() => orgJobGradeTableRows(grades, sort), [grades, sort])
  return <ArchiveTable columns={JOB_GRADE_COLUMNS} rows={tableRows} sort={sort} onSort={onSort} />
}
