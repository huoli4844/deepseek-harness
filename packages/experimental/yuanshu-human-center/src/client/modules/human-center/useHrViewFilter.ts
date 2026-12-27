/** 办理视图筛选状态 hook：支持父级受控风险下钻，也支持组件内部默认筛选。 */
import { useCallback, useState } from 'react'
import { EMPTY_HR_VIEW_FILTER } from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'

/**
 * 读取当前筛选条件并返回更新函数；传入受控值时由父级维护，否则组件内部维护。
 * @param controlled - 父级传入的筛选条件。
 * @param onChange - 筛选条件变化回调。
 * @returns 当前筛选条件与更新函数。
 */
export function useHrViewFilter(controlled?: HrViewFilter,
  onChange?: (filter: HrViewFilter) => void): readonly [HrViewFilter, (next: HrViewFilter) => void] {
  const [local, setLocal] = useState<HrViewFilter>(EMPTY_HR_VIEW_FILTER)
  const current = controlled ?? local
  const update = useCallback((next: HrViewFilter) => {
    if (controlled === undefined) setLocal(next)
    onChange?.(next)
  }, [controlled, onChange])
  return [current, update]
}
