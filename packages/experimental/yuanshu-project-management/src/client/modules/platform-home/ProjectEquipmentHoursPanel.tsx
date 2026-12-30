/** 项目工作台「设备工时」页签：按所选项目读取真实设备工时记录，空列表与读取失败分开呈现。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { EquipmentHoursResult } from './project-workbench-model.ts'
import { loadProjectEquipmentHours } from './project-workbench-source.ts'
import { equipmentHourColumns, equipmentHourRows } from './project-workbench-viewmodel.ts'
import { managementFilter, managementSort } from './project-management-viewmodel.ts'
import { ProjectManagementTable } from './ProjectManagementScreens.tsx'
import { NoProjectNotice, ProjectPicker } from './ProjectWorkbenchResources.tsx'
import css from './project-workbench.module.css'

/** 设备工时列表按项目整批读取，分页固定单页，页码切换保持空实现。 */
function keepFirstPage(): void { }

/**
 * 渲染设备工时页签：支持切换项目、按已加载记录筛选排序，并显示空列表说明。
 * @param props - 本地化函数、项目列表、当前项目与项目切换回调。
 * @returns 设备工时页签内容。
 */
export function ProjectEquipmentHoursPanel({ t, projects, project, onSelectProject }: {
  readonly t: WorkbenchT
  readonly projects: readonly ProjectCardData[]
  readonly project?: ProjectCardData | undefined
  readonly onSelectProject: (code: string) => void
}) {
  const [result, setResult] = useState<EquipmentHoursResult>()
  const [reload, setReload] = useState(0)
  const [sort, setSort] = useState({ key: '', descending: false })
  const [query, setQuery] = useState('')
  const code = project?.code
  useEffect(() => {
    if (code === undefined) {
      setResult(undefined)
      return
    }
    const controller = new AbortController()
    setResult(undefined)
    void loadProjectEquipmentHours(code, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult(data)
    })
    return () => { controller.abort() }
  }, [code, reload])
  const allRows = useMemo(() => equipmentHourRows(result), [result])
  const filtered = useMemo(() => managementFilter(allRows, query), [allRows, query])
  const rows = useMemo(() => managementSort(filtered, sort.key, sort.descending), [filtered, sort])
  const sortBy = useCallback((key: string) => {
    setSort(previous => ({ key, descending: previous.key === key && !previous.descending }))
  }, [])
  const trimmedQuery = query.trim()
  const filterSummary = trimmedQuery === '' ? undefined : `筛选后 ${rows.length} / ${allRows.length} 条`
  return <>
    <div className={css.subTabsRow}>
      <span className={css.muted}>设备工时按所选项目读取，数据来自设备排程与工时记录。</span>
      <ProjectPicker projects={projects} selectedCode={project?.code ?? ''} onChange={onSelectProject} />
    </div>
    <section className={css.stack} aria-label="设备工时">
      {project === undefined
        ? <NoProjectNotice label="当前工作台暂未返回项目列表，无法选择项目查看设备工时。" />
        : result === undefined
          ? <p role="status" className={css.muted}>正在加载设备工时…</p>
          : result.error !== undefined
            ? <div role="alert" className={css.notice}>
              <p className={css.noticeText}>{result.error}</p>
              <button type="button" className={css.assistantSend}
                onClick={() => { setReload(value => value + 1) }}>重试</button>
            </div>
            : <ProjectManagementTable columns={equipmentHourColumns} rows={rows}
              total={result.total ?? allRows.length} loaded={allRows.length} page={1} pageCount={1} canGoNext={false}
              onPage={keepFirstPage} sortKey={sort.key} descending={sort.descending} onSort={sortBy} t={t}
              query={query} onQueryChange={setQuery} filterSummary={filterSummary}
              filterHint="关键词与表头排序仅作用于当前项目已加载的设备工时记录。"
              emptyText={trimmedQuery === '' ? '当前项目暂无设备工时记录。' : '没有符合当前筛选条件的设备工时记录。'}
              emptyAction={trimmedQuery === ''
                ? undefined
                : <button type="button" className={css.portfolioAction} onClick={() => { setQuery('') }}>清除筛选</button>} />}
    </section>
  </>
}
