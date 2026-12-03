/** 网盘表格视图模型：目录先排序，随后分页。 */
import type { DriveEntry } from './source.ts'

export type DriveSortField = 'name' | 'kind' | 'size' | 'updatedAt'
export interface DriveSort { readonly field: DriveSortField; readonly direction: 'asc' | 'desc' }

/** 对完整目录排序，避免后端分页后排序造成跨页错序。 */
export function sortDriveEntries(entries: readonly DriveEntry[], sort: DriveSort): readonly DriveEntry[] {
  const direction = sort.direction === 'asc' ? 1 : -1
  return [...entries].sort((left, right) => {
    const value = sort.field === 'size'
      ? left.size - right.size
      : left[sort.field].localeCompare(right[sort.field], 'zh-CN')
    return value * direction || left.id - right.id
  })
}

/** 当前页码所在的十页导航组。 */
export function drivePageNumbers(page: number, pages: number): readonly number[] {
  const start = Math.floor((page - 1) / 10) * 10 + 1
  return Array.from({ length: Math.max(0, Math.min(10, pages - start + 1)) }, (_, index) => start + index)
}
