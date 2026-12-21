/** 单据台账分组导航：资源较多时先选择业务分组，再选择具体单据类型，并记住各组上次资源。 */
import { useCallback, useEffect, useState } from 'react'
import { ManagementTabs } from '../../shared/management/ManagementTabs.tsx'
import type { HrResourceGroup } from './hr-resource-model.ts'

function categoryFor(group: HrResourceGroup, resource: string) {
  return group.subgroups?.find(subgroup => subgroup.resources.includes(resource)) ?? group.subgroups?.[0]
}

/**
 * 渲染单据台账的分组与资源页签；未配置分组的业务域继续使用单层资源页签。
 * @param props - 业务域定义、当前资源与资源切换回调。
 * @returns 分组和资源页签导航。
 */
export function HrLedgerNav({ group, resource, onResourceChange }: {
  readonly group: HrResourceGroup
  readonly resource: string
  readonly onResourceChange: (resource: string) => void
}) {
  const subgroups = group.subgroups ?? []
  const [categoryId, setCategoryId] = useState(() => categoryFor(group, resource)?.id ?? '')
  const [lastResourceByCategory, setLastResourceByCategory] = useState<Readonly<Record<string, string>>>({})
  useEffect(() => {
    const matched = categoryFor(group, resource)
    if (matched !== undefined && matched.id !== categoryId) setCategoryId(matched.id)
  }, [group, resource, categoryId])
  const activeCategory = subgroups.find(subgroup => subgroup.id === categoryId) ?? subgroups[0]
  const activeResources = activeCategory === undefined ? group.resources
    : group.resources.filter(item => activeCategory.resources.includes(item.id))
  const changeCategory = useCallback((nextId: string) => {
    const next = subgroups.find(subgroup => subgroup.id === nextId)
    if (next === undefined) return
    setCategoryId(nextId)
    const remembered = lastResourceByCategory[nextId]
    const target = remembered !== undefined && next.resources.includes(remembered) ? remembered : next.resources[0]
    if (target !== undefined && target !== resource) onResourceChange(target)
  }, [subgroups, lastResourceByCategory, resource, onResourceChange])
  const changeResource = useCallback((nextResource: string) => {
    const matched = categoryFor(group, nextResource)
    if (matched !== undefined) setCategoryId(matched.id)
    if (activeCategory !== undefined) {
      setLastResourceByCategory(previous => ({ ...previous, [activeCategory.id]: nextResource }))
    }
    onResourceChange(nextResource)
  }, [group, activeCategory, onResourceChange])
  if (subgroups.length === 0) {
    return <ManagementTabs label={`${group.label}单据台账`} value={resource}
      onChange={onResourceChange} items={group.resources.map(item => ({ id: item.id, label: item.label }))} />
  }
  return <>
    <ManagementTabs label={`${group.label}单据分组`} value={activeCategory?.id ?? ''}
      onChange={changeCategory} items={subgroups.map(subgroup => ({ id: subgroup.id, label: subgroup.label }))} />
    {activeResources.length > 1 && <ManagementTabs label={`${group.label}单据台账`} value={resource}
      onChange={changeResource} items={activeResources.map(item => ({ id: item.id, label: item.label }))} />}
  </>
}
