/** 组织与编制数据表格容器：维护列排序并复用统一档案表格展示部门直属成员。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { HTMLAttributes } from 'react'
import { ArchiveTable } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveColumn, ArchiveSort } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import derivedCss from './hr-derived-views.module.css'
import { orgMemberTableRows, toggleOrgSort } from './hr-org-viewmodel.ts'
import type { HrOrgMemberRow } from './hr-org-model.ts'

const MEMBER_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'name', label: '姓名', width: 130 },
  { key: 'username', label: '账号', width: 140 },
  { key: 'roles', label: '角色', width: 220 },
  { key: 'status', label: '状态', width: 104 },
  { key: 'created', label: '账号创建', width: 130 },
]

/**
 * 展示部门直属成员列表，支持按列排序；提供调整部门回调时附带行级调整入口与拖拽属性。
 * @param props - 成员展示行、调整部门回调与行交互属性。
 * @returns 成员表格。
 */
export function HrOrgMemberTable({ rows, onAdjust, rowProps, resetKey = '' }: {
  readonly rows: readonly HrOrgMemberRow[]
  readonly onAdjust?: ((memberId: number) => void) | undefined
  readonly rowProps?: ((memberId: number) => HTMLAttributes<HTMLTableRowElement>) | undefined
  /** 切换部门时变化，用于回到第一页。 */
  readonly resetKey?: string | undefined
}) {
  const [sort, setSort] = useState<ArchiveSort>({ key: 'name', direction: 'asc' })
  const [page, setPage] = useState(1)
  useEffect(() => { setPage(1) }, [resetKey])
  const onSort = useCallback((key: string) => { setSort(previous => toggleOrgSort(previous, key)) }, [])
  const tableRows = useMemo(() => orgMemberTableRows(rows, sort), [rows, sort])
  const range = pageWindow(tableRows.length, page)
  const pageRows = tableRows.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])
  const renderActions = useCallback((key: number | string) => {
    const memberId = typeof key === 'number' ? key : Number(key)
    const name = rows.find(row => row.id === memberId)?.name ?? '成员'
    return <button type="button" className={derivedCss.actionButton} aria-label={`调整${name}的部门`}
      onClick={() => { onAdjust?.(memberId) }}>调整部门</button>
  }, [onAdjust, rows])
  const archiveRowProps = useMemo(() => rowProps === undefined ? undefined
    : (key: number | string) => rowProps(typeof key === 'number' ? key : Number(key)), [rowProps])
  return <>
    <ArchiveTable columns={MEMBER_COLUMNS} rows={pageRows} sort={sort} onSort={onSort}
      {...(onAdjust === undefined ? {} : { actionsLabel: '操作', renderActions })}
      rowProps={archiveRowProps} />
    <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="部门成员分页" />
  </>
}
