/** 单据台账分组导航：一级页签只展示主单据，其余资源收进可搜索的「更多单据」弹窗。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { WorkbenchModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HrResourceGroup, HrResourceRef } from './hr-resource-model.ts'
import css from './hr-ledger-nav.module.css'

function categoryFor(group: HrResourceGroup, resource: string) {
  return group.subgroups?.find(subgroup => subgroup.resources.includes(resource)) ?? group.subgroups?.[0]
}

function defaultResourceFor(group: HrResourceGroup, categoryId: string | undefined): string | undefined {
  const category = group.subgroups?.find(subgroup => subgroup.id === categoryId) ?? group.subgroups?.[0]
  if (category === undefined) return group.primary?.[0] ?? group.resources[0]?.id
  return group.resources.find(item => category.primary?.includes(item.id))?.id ?? category.resources[0]
}

/**
 * 渲染单据台账的分组、主单据页签与更多单据入口。
 * @param props - 业务域定义、当前资源与资源切换回调。
 * @returns 分组和资源导航。
 */
export function HrLedgerNav({ group, resource, onResourceChange }: {
  readonly group: HrResourceGroup
  readonly resource: string
  readonly onResourceChange: (resource: string) => void
}) {
  const subgroups = group.subgroups ?? []
  const [categoryId, setCategoryId] = useState(() => categoryFor(group, resource)?.id ?? '')
  const [lastResourceByCategory, setLastResourceByCategory] = useState<Readonly<Record<string, string>>>({})
  const [moreOpen, setMoreOpen] = useState(false)
  const [moreQuery, setMoreQuery] = useState('')
  useEffect(() => {
    const matched = categoryFor(group, resource)
    if (matched !== undefined && matched.id !== categoryId) setCategoryId(matched.id)
  }, [group, resource, categoryId])
  const activeCategory = subgroups.find(subgroup => subgroup.id === categoryId) ?? subgroups[0]
  const activeResources = activeCategory === undefined ? group.resources
    : group.resources.filter(item => activeCategory.resources.includes(item.id))
  const primaryIds = activeCategory?.primary ?? group.primary
  const primaryResources = primaryIds === undefined ? activeResources
    : activeResources.filter(item => primaryIds.includes(item.id))
  const secondaryResources = primaryIds === undefined ? []
    : activeResources.filter(item => !primaryIds.includes(item.id))
  const secondaryActive = secondaryResources.some(item => item.id === resource)
  const changeCategory = useCallback((nextId: string) => {
    const next = subgroups.find(subgroup => subgroup.id === nextId)
    if (next === undefined) return
    setCategoryId(nextId)
    const remembered = lastResourceByCategory[nextId]
    const target = remembered !== undefined && next.resources.includes(remembered) ? remembered
      : defaultResourceFor(group, nextId)
    if (target !== undefined && target !== resource) onResourceChange(target)
  }, [group, subgroups, lastResourceByCategory, resource, onResourceChange])
  const changeResource = useCallback((nextResource: string) => {
    const matched = categoryFor(group, nextResource)
    if (matched !== undefined) setCategoryId(matched.id)
    if (activeCategory !== undefined) {
      setLastResourceByCategory(previous => ({ ...previous, [activeCategory.id]: nextResource }))
    }
    onResourceChange(nextResource)
  }, [group, activeCategory, onResourceChange])
  const filteredMore = useMemo(() => {
    const keyword = moreQuery.trim().toLowerCase()
    if (keyword === '') return secondaryResources
    return secondaryResources.filter(item => item.label.toLowerCase().includes(keyword) || item.id.includes(keyword))
  }, [secondaryResources, moreQuery])
  const openMore = useCallback(() => { setMoreQuery(''); setMoreOpen(true) }, [])
  const closeMore = useCallback(() => { setMoreOpen(false) }, [])
  const moreSelect = secondaryResources.length > 0 && <div className={css.more}>
    <button type="button" className={css.moreButton} aria-haspopup="dialog"
      onClick={openMore}>更多单据（{secondaryResources.length}）</button>
    {secondaryActive && <span className={css.active}>
      当前查看：{activeResources.find((item: HrResourceRef) => item.id === resource)?.label ?? resource}
    </span>}
    {moreOpen && <WorkbenchModal open title={`${group.label}更多单据`} closeLabel="关闭"
      onClose={closeMore} maxWidth={420}>
      <div className={css.moreDialog}>
        <input className={css.moreSearch} type="search" aria-label="搜索单据类型"
          placeholder="输入单据名称搜索" autoFocus value={moreQuery}
          onChange={(event) => { setMoreQuery(event.target.value) }} />
        {filteredMore.length === 0 ? <p className={css.moreEmpty}>没有匹配的单据类型。</p>
          : <ul className={css.moreList}>{filteredMore.map(item => <li key={item.id}>
            <button type="button" className={css.moreOption} aria-current={item.id === resource ? 'true' : undefined}
              onClick={() => { changeResource(item.id); setMoreOpen(false) }}>
              {item.label}
              {item.id === resource && <small>当前</small>}
            </button>
          </li>)}</ul>}
      </div>
    </WorkbenchModal>}
  </div>
  const primaryTabs = primaryResources.length > 0 && <ManagementTabs label={`${group.label}单据台账`} value={resource}
    onChange={changeResource} items={primaryResources.map(item => ({ id: item.id, label: item.label }))} />
  if (subgroups.length === 0) {
    return <>
      {primaryTabs}
      {moreSelect}
    </>
  }
  return <>
    <ManagementTabs label={`${group.label}单据分组`} value={activeCategory?.id ?? ''}
      onChange={changeCategory} items={subgroups.map(subgroup => ({ id: subgroup.id, label: subgroup.label }))} />
    {primaryTabs}
    {moreSelect}
  </>
}
