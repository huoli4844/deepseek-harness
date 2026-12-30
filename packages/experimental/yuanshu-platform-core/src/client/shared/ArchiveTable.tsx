/** 档案表格展示排序、列宽和单元格提示，仅维护列宽交互状态。 */
import { useRef, useState } from 'react'
import type { HTMLAttributes, PointerEvent, ReactNode } from 'react'
import { IconChevronDownOutlineRegular, IconChevronUpOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './table.module.css'

/** 定义档案列表列名、初始宽度和可排序性。 */
export interface ArchiveColumn {
  readonly key: string
  readonly label: string
  readonly width?: number
  readonly sortable?: boolean
}

/** 带颜色的枚举单元格：以胶囊标签呈现，tone 决定颜色语义。 */
export interface ArchiveCellTag {
  readonly text: string
  readonly tone: 'success' | 'warn' | 'danger' | 'muted' | 'brand'
}

/** 记录进入表格前已格式化的单元格内容；枚举值可传标签对象获得颜色区分。 */
export interface ArchiveRow {
  readonly key: number | string
  readonly cells: Readonly<Record<string, string | number | ArchiveCellTag | undefined>>
}

/** 表格当前由后台执行的排序。 */
export interface ArchiveSort {
  readonly key: string
  readonly direction: 'asc' | 'desc'
}

interface ResizeDrag {
  readonly key: string
  readonly x: number
  readonly width: number
}

const minWidth = 80
const maxWidth = 640
const defaultWidth = 132
const actionsWidth = 104
const contentWidthCap = 320

/** 估算文字在表格中的渲染宽度，中文按全角、英文数字按半角折算。 */
function textWidth(text: string): number {
  let units = 0
  for (const char of text) units += (char.codePointAt(0) ?? 0) > 0x2e80 ? 1 : 0.58
  return Math.ceil(units * 13 + 28)
}

/** 根据表头与单元格内容估算列宽，并受调用方基线列宽和上限约束。 */
function preferredColumnWidth(column: ArchiveColumn, rows: readonly ArchiveRow[]): number {
  const declared = column.width ?? defaultWidth
  const headerWidth = textWidth(column.label) + 18
  let contentWidth = 0
  for (const row of rows) {
    const raw = row.cells[column.key]
    const text = typeof raw === 'object' ? raw.text : raw === undefined ? '' : String(raw)
    contentWidth = Math.max(contentWidth, textWidth(text))
  }
  return Math.max(declared, Math.min(contentWidthCap, Math.max(headerWidth, contentWidth)))
}

/** 渲染支持排序、调整列宽及查看完整值的档案表格。 */
export function ArchiveTable({ columns, rows, sort, onSort, actionsLabel, renderActions, stickyHeader, headerRow, rowProps }: {
  readonly columns: readonly ArchiveColumn[]
  readonly rows: readonly ArchiveRow[]
  readonly sort?: ArchiveSort | undefined
  readonly onSort: (key: string) => void
  readonly actionsLabel?: string
  readonly renderActions?: (key: number | string) => ReactNode
  /** 为数据行附加拖拽或右键等交互属性；按行键返回。 */
  readonly rowProps?: ((key: number | string) => HTMLAttributes<HTMLTableRowElement>) | undefined
  readonly headerRow?: ReactNode
  readonly stickyHeader?: boolean
}) {
  const [widths, setWidths] = useState<Readonly<Record<string, number>>>({})
  const drag = useRef<ResizeDrag>(undefined)
  const hasActions = renderActions !== undefined
  const widthOf = (column: ArchiveColumn) => widths[column.key] ?? column.width ?? defaultWidth
  const preferredOf = (column: ArchiveColumn) => widths[column.key] ?? preferredColumnWidth(column, rows)
  const tableWidth = columns.reduce((sum, column) => sum + widthOf(column), hasActions ? actionsWidth : 0)
  const preferredTotal = columns.reduce((sum, column) => sum + preferredOf(column), hasActions ? actionsWidth : 0)
  const percentOf = (column: ArchiveColumn) => `${((preferredOf(column) / preferredTotal) * 100).toFixed(2)}%`

  const setWidth = (key: string, width: number) => {
    const bounded = Math.max(minWidth, Math.min(maxWidth, Math.round(width)))
    setWidths(previous => previous[key] === bounded ? previous : { ...previous, [key]: bounded })
  }

  const startResize = (event: PointerEvent<HTMLSpanElement>, column: ArchiveColumn) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      key: column.key,
      x: event.clientX,
      width: event.currentTarget.parentElement?.getBoundingClientRect().width ?? widthOf(column),
    }
  }

  return <div className={css.tableWrap}>
    <table className={`${css.table} ${css.archiveTable}${stickyHeader ? ` ${css.archiveStickyHeader}` : ''}`}
      style={{ width: '100%', minWidth: tableWidth }}>
      <colgroup>
        {columns.map(column => <col key={column.key} style={{ width: percentOf(column) }} />)}
        {hasActions && <col style={{ width: `${((actionsWidth / preferredTotal) * 100).toFixed(2)}%` }} />}
      </colgroup>
      <thead><tr>
        {columns.map((column, index) => {
          const direction = sort?.key === column.key ? sort.direction : undefined
          return <th key={column.key} scope="col" aria-label={column.label}
            aria-sort={direction === undefined ? undefined : direction === 'asc' ? 'ascending' : 'descending'}>
            {column.sortable === false ? <span className={css.archiveValue}>{column.label}</span>
              : <button type="button" className={css.archiveSort} onClick={() => { onSort(column.key) }}>
                <span className={css.archiveValue}>{column.label}</span>
                {direction === 'asc' && <IconChevronUpOutlineRegular aria-hidden size={14} />}
                {direction === 'desc' && <IconChevronDownOutlineRegular aria-hidden size={14} />}
              </button>}
            {(index + 1 < columns.length || hasActions) && <span className={css.archiveResize}
              role="separator" aria-orientation="vertical" aria-label={column.label}
              aria-valuemin={minWidth} aria-valuemax={maxWidth} aria-valuenow={widthOf(column)} tabIndex={0}
              onPointerDown={(event) => { startResize(event, column) }}
              onPointerMove={(event) => {
                const active = drag.current
                if (active?.key === column.key) setWidth(active.key, active.width + event.clientX - active.x)
              }}
              onLostPointerCapture={() => { drag.current = undefined }}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                event.preventDefault()
                setWidth(column.key, widthOf(column) + (event.key === 'ArrowRight' ? 12 : -12))
              }} />}
          </th>
        })}
        {hasActions && <th scope="col" className={css.actionCell}>{actionsLabel}</th>}
      </tr>{headerRow}</thead>
      <tbody>{rows.map(row => <tr key={row.key} {...rowProps?.(row.key)}>
        {columns.map((column) => {
          const raw = row.cells[column.key]
          const tag = typeof raw === 'object' ? raw : undefined
          const display = tag !== undefined ? tag.text
            : typeof raw === 'number' ? String(raw)
              : typeof raw === 'string' && raw !== '' ? raw : '—'
          return <Tooltip key={column.key} label={display} side="top" portal delayMs={250}>
            <td><span className={tag === undefined ? css.archiveValue : css.archiveTag}
              data-tone={tag?.tone}>{display}</span></td>
          </Tooltip>
        })}
        {renderActions !== undefined && <td className={css.actionCell}>{renderActions(row.key)}</td>}
      </tr>)}</tbody>
    </table>
  </div>
}
