/**
 * 组织架构页面容器：负责部门树与完整成员目录的独立加载状态，以及组织树节点选择编排。
 *
 * 唯一持有状态与副作用的客户端模块；只调用只读数据源，不发送成员写请求。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  OrganizationSource,
  RawDepartment,
  RawOrganizationMember,
} from './organization-model.ts'
import type { OrganizationSelection } from './organization-viewmodel.ts'
import { buildOrganizationViewModel } from './organization-viewmodel.ts'
import { createLiveOrganizationSource } from './organization-source.ts'
import { OrganizationView } from './components/OrganizationView.tsx'
import { publicCenterCss as css, type SectionLoad } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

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
  const [directory, setDirectory] = useState<SectionLoad<readonly RawOrganizationMember[]>>({ state: 'loading' })
  const [selection, setSelection] = useState<OrganizationSelection>()
  const [keyword, setKeyword] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const runner = source ?? createLiveOrganizationSource()
    setDepartments({ state: 'loading' })
    setDirectory({ state: 'loading' })
    void runner.loadDepartments(controller.signal).then((result) => {
      if (!controller.signal.aborted) setDepartments(result)
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] public center organization departments failed', error instanceof Error ? error.name : 'unknown error')
      setDepartments({ state: 'failure' })
    })
    void runner.loadDirectory(controller.signal).then((result) => {
      if (!controller.signal.aborted) setDirectory(result)
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] public center organization directory failed', error instanceof Error ? error.name : 'unknown error')
      setDirectory({ state: 'failure' })
    })
    return () => { controller.abort() }
  }, [source])

  const model = useMemo(
    () => buildOrganizationViewModel({ departments, directory, selection, keyword }),
    [departments, directory, selection, keyword],
  )
  const select = useCallback((next: OrganizationSelection) => { setSelection(next) }, [])

  return (
    <div className={css.root}>
      <div className={css.content}>
        <OrganizationView model={model} keyword={keyword} onKeywordChange={setKeyword} onSelect={select} />
      </div>
    </div>
  )
}
