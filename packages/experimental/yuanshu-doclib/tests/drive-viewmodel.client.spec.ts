/** 网盘完整目录排序后再分页，避免跨页错序。 */
import { expect, it } from 'vitest'
import { drivePageNumbers, sortDriveEntries } from '../src/client/drive/viewmodel.ts'

it('按文件名称排序完整目录，页码导航按十页分组', () => {
  const entries = [
    { id: 2, parentId: 0, name: '乙.xlsx', kind: 'file' as const, size: 2, updatedAt: '' },
    { id: 1, parentId: 0, name: '甲.xlsx', kind: 'file' as const, size: 1, updatedAt: '' },
  ]
  expect(sortDriveEntries(entries, { field: 'name', direction: 'asc' }).map(item => item.name))
    .toEqual(['甲.xlsx', '乙.xlsx'])
  expect(drivePageNumbers(12, 23)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
})
