/** 网盘文件列表沿用项目文件夹的表格、类型徽标与右键入口。 */
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DoclibT } from '../model.ts'
import { kindByName } from '../viewmodel.ts'
import { ColumnResizer, useColumnWidths } from '../components/ColumnResizer.tsx'
import { FileBadge, FolderBadge } from '../components/FileBadge.tsx'
import type { DriveEntry } from './source.ts'
import type { DriveSort, DriveSortField } from './viewmodel.ts'
import css from '../doclib.module.css'
import filesCss from '../files.module.css'

/** 网盘目录与项目文件夹同样以名称列为主要操作入口，不显示操作列。 */
export function DriveTable({ entries, sort, t, onSort, onOpen, onMenu }: {
  readonly entries: readonly DriveEntry[]
  readonly sort: DriveSort
  readonly t: DoclibT
  readonly onSort: (field: DriveSortField) => void
  readonly onOpen: (entry: DriveEntry) => void
  readonly onMenu: (event: React.MouseEvent, entry: DriveEntry) => void
}) {
  const columns = useColumnWidths<DriveSortField>()
  const header = (field: DriveSortField, label: string) => <th scope="col"
    style={columns.widths[field] === undefined ? undefined : { width: columns.widths[field] }}
    aria-sort={sort.field === field ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button type="button" className={filesCss.sortHeader} onClick={() => { onSort(field) }}>
      {label}{sort.field === field ? (sort.direction === 'asc' ? ' ↑' : ' ↓') : ''}
    </button>
    <ColumnResizer label={t('doclib.column.resize')} onResize={(width) => { columns.resize(field, width) }} />
  </th>
  return <div className={css.tableWrap}>
    <table className={css.table}>
      <thead><tr>{header('name', t('doclib.column.name'))}{header('kind', t('doclib.column.kind'))}
        {header('size', t('doclib.column.size'))}{header('updatedAt', t('doclib.column.updatedAt'))}</tr></thead>
      <tbody>{entries.map(item => <tr key={item.id}
        onClick={(event) => { if (!(event.target instanceof Element && event.target.closest('button'))) onOpen(item) }}
        onContextMenu={(event) => { event.preventDefault(); onMenu(event, item) }}>
        <td className={css.nameCell}>
          {item.kind === 'folder' ? <FolderBadge /> : <FileBadge kind={kindByName(item.name)} />}
          <Tooltip label={item.name} onlyWhenClipped portal side="bottom">
            <button type="button" className={css.nameButton} onClick={() => { onOpen(item) }}>{item.name}</button>
          </Tooltip>
        </td>
        <td className={css.mutedCell}>{t(item.kind === 'folder' ? 'doclib.fileKind.directory' : 'doclib.fileKind.file')}</td>
        <td className={css.mutedCell}>{item.kind === 'file' ? item.size.toLocaleString() : '—'}</td>
        <td className={css.mutedCell}>{item.updatedAt
          ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.updatedAt))
          : '—'}</td>
      </tr>)}</tbody>
    </table>
    {entries.length === 0 && <p className={css.tableState}>{t('doclib.empty')}</p>}
  </div>
}
