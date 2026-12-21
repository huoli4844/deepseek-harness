/** 业务域内办理视图到单据台账的跳转上下文：按资源与关键字打开台账并选中记录。 */
import { createContext, useContext, type ReactNode } from 'react'

/** 从办理视图打开单据台账；keyword 为空时打开完整台账。 */
export type HrOpenRecord = (resource: string, keyword?: string) => void

const DomainNavigationContext = createContext<HrOpenRecord | undefined>(undefined)

/**
 * 提供业务域内打开台账的跳转函数。
 * @param props - 跳转函数与子树。
 * @returns 带上下文的内容。
 */
export function HrDomainNavigationProvider({ value, children }: {
  readonly value: HrOpenRecord | undefined
  readonly children: ReactNode
}) {
  return <DomainNavigationContext.Provider value={value}>{children}</DomainNavigationContext.Provider>
}

/** 读取当前业务域的台账跳转函数；独立渲染视图时返回 undefined。 */
export function useHrOpenRecord(): HrOpenRecord | undefined {
  return useContext(DomainNavigationContext)
}
