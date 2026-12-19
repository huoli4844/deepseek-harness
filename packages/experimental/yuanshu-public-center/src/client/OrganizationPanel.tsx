/**
 * 组织架构页面容器：负责部门、直属人数与成员分页的独立加载状态，以及搜索与选择编排。
 *
 * 唯一持有状态与副作用的客户端模块；只调用只读数据源，不发送成员写请求。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SectionLoad } from './model.ts'
import type {
  OrganizationSource,
  RawDepartment,
  RawMemberPage,
} from './organization-model.ts'
import { ORGANIZATION_PAGE_SIZE, buildOrganizationViewModel } from './organization-viewmodel.ts'
import { createLiveOrganizationSource } from './organization-source.ts'
import { OrganizationView } from './components/OrganizationView.tsx'
import css from './public-center.module.css'

/** 组织架构页面容器属性。 */
export interface OrganizationPanelProps {
  readonly source?: OrganizationSource | undefined
}

/**
 * 渲染组织架构页面容器。
 * @param props - 可替换的组织数据源。
 * @returns 组织架构页面元素。
 */
export function OrganizationPanel({ source }: OrganizationPanelProps) {
  const [departments, setDepartments] = useState<SectionLoad<readonly RawDepartment[]>>({ state: 'loading' })
  const [counts, setCounts] = useState<SectionLoad<ReadonlyMap<number, number>>>({ state: 'loading' })
  const [members, setMembers] = useState<SectionLoad<RawMemberPage>>({ state: 'loading' })
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<number | undefined>(undefined)
  const [draftKeyword, setDraftKeyword] = useState('')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const runner = source ?? createLiveOrganizationSource()
    setDepartments({ state: 'loading' })
    setCounts({ state: 'loading' })
    void runner.loadDepartments(controller.signal).then((result) => {
      if (!controller.signal.aborted) setDepartments(result)
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] public center organization departments failed', error instanceof Error ? error.name : 'unknown error')
      setDepartments({ state: 'failure' })
    })
    void runner.loadMemberCounts(controller.signal).then((result) => {
      if (!controller.signal.aborted) setCounts(result)
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] public center organization counts failed', error instanceof Error ? error.name : 'unknown error')
      setCounts({ state: 'failure' })
    })
    return () => { controller.abort() }
  }, [source, reloadToken])

  useEffect(() => {
    const controller = new AbortController()
    const runner = source ?? createLiveOrganizationSource()
    setMembers({ state: 'loading' })
    const query = {
      page,
      pageSize: ORGANIZATION_PAGE_SIZE,
      keyword,
      ...(selectedDepartmentId === undefined ? {} : { departmentId: selectedDepartmentId }),
    }
    void runner.loadMembers(query, controller.signal).then((result) => {
      if (!controller.signal.aborted) setMembers(result)
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] public center organization members failed', error instanceof Error ? error.name : 'unknown error')
      setMembers({ state: 'failure' })
    })
    return () => { controller.abort() }
  }, [source, page, keyword, selectedDepartmentId, reloadToken])

  const model = useMemo(() => buildOrganizationViewModel({
    departments,
    counts,
    members,
    selectedDepartmentId,
    keyword,
  }), [departments, counts, members, selectedDepartmentId, keyword])

  const selectDepartment = useCallback((id: number) => {
    setSelectedDepartmentId(id)
    setPage(1)
  }, [])

  const search = useCallback(() => {
    const next = draftKeyword.trim()
    if (next === keyword && page === 1) {
      setReloadToken(value => value + 1)
      return
    }
    setKeyword(next)
    setPage(1)
  }, [draftKeyword, keyword, page])

  return (
    <div className={css.root}>
      <div className={css.content}>
        <OrganizationView
          model={model}
          draftKeyword={draftKeyword}
          onDraftKeywordChange={setDraftKeyword}
          onSearch={search}
          onSelectDepartment={selectDepartment}
          onPage={setPage}
        />
      </div>
    </div>
  )
}
