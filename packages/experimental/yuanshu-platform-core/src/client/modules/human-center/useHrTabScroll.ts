/** 人力工作台滚动位置保持：按一级视图记录页面与业务域内容滚动高度，返回时恢复。 */
import { useCallback, useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { HrTabId } from './hr-resource-model.ts'

/**
 * 记录每个一级视图离开时的滚动高度，并在重新进入时恢复。
 * @param view - 当前一级视图。
 * @returns 页面与业务域内容的滚动容器引用，以及切换前保存滚动位置的函数。
 */
export function useHrTabScroll(view: HrTabId): {
  readonly scrollRef: RefObject<HTMLDivElement | null>
  readonly contentScrollRef: RefObject<HTMLDivElement | null>
  readonly saveForLeave: (next: HrTabId) => void
} {
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentScrollRef = useRef<HTMLDivElement>(null)
  const outerPositions = useRef<Partial<Record<HrTabId, number>>>({})
  const innerPositions = useRef<Partial<Record<HrTabId, number>>>({})
  const saveForLeave = useCallback((next: HrTabId) => {
    if (next === view) return
    outerPositions.current[view] = scrollRef.current?.scrollTop ?? 0
    innerPositions.current[view] = contentScrollRef.current?.scrollTop ?? 0
  }, [view])
  useLayoutEffect(() => {
    if (scrollRef.current !== null) scrollRef.current.scrollTop = outerPositions.current[view] ?? 0
    if (contentScrollRef.current !== null) contentScrollRef.current.scrollTop = innerPositions.current[view] ?? 0
  }, [view])
  return { scrollRef, contentScrollRef, saveForLeave }
}
