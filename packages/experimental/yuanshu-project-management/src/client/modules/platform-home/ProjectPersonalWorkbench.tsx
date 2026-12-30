/** 我的事项容器：按项目经理每日事项组织个人任务、风险、门禁与里程碑，支持分类、搜索、分页和下钻办理。 */
import { useCallback, useMemo, useState } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { RecordPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { ProjectHome } from './project-home-model.ts'
import type { PersonalRow } from './project-workbench-model.ts'
import type { PersonalCountKey, ProjectNavigationTarget } from './project-navigation.ts'
import { personalRowNavigation, personalSectionActionLabel } from './project-navigation.ts'
import { PERSONAL_SOURCE, personalWorkbenchView } from './project-workbench-viewmodel.ts'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import { ProjectAssistant } from './ProjectAssistant.tsx'
import css from './project-workbench.module.css'

const DEFAULT_PROMPTS = ['汇总当前项目/任务风险', '生成项目周报草稿'] as const
const TITLE_LABELS = new Set(['任务名称', '风险事项', '门禁名称', '里程碑'])
type CategoryFilter = 'all' | PersonalCountKey
const CATEGORIES: readonly CategoryFilter[] = ['all', 'tasks', 'risks', 'gates', 'milestones']
const CATEGORY_LABELS: Readonly<Record<CategoryFilter, string>> = {
  all: '全部', tasks: '任务', risks: '风险', gates: '门禁', milestones: '里程碑',
}

function rowSummary(row: PersonalRow): string {
  return row.fields
    .filter(field => field.value !== undefined && !TITLE_LABELS.has(field.label))
    .map(field => `${field.label}：${field.value}`)
    .join(' · ')
}

function matchesRow(row: PersonalRow, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true
  return [row.title, row.context, ...row.fields.map(field => `${field.label} ${field.value ?? ''}`)]
    .some(text => text.toLowerCase().includes(needle))
}

/**
 * 渲染我的事项：个人任务、风险、门禁、里程碑列表与详情；字段缺失时以紧凑说明提示。
 * @param props - 本地化函数、工作台首页数据、项目卡、工作台助手回调与页签下钻回调。
 * @returns 个人事项区块。
 */
export function ProjectPersonalWorkbench({ t, home, projects, onAskAssistant, onNavigate }: {
  readonly t: WorkbenchT
  readonly home: ProjectHome
  readonly projects: readonly ProjectCardData[]
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onNavigate?: ((target: ProjectNavigationTarget) => void) | undefined
}) {
  const view = useMemo(() => personalWorkbenchView(home), [home])
  const [selectedKey, setSelectedKey] = useState<string>()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [page, setPage] = useState(1)
  const searchedSections = useMemo(() => view.sections
    .filter(section => category === 'all' || section.key === category)
    .map(section => ({ ...section, rows: section.rows.filter(row => matchesRow(row, query)) })),
  [view.sections, category, query])
  const totalRows = searchedSections.reduce((total, section) => total + section.rows.length, 0)
  const range = pageWindow(totalRows, page)
  const pagedSections = useMemo(() => {
    let offset = 0
    return searchedSections.map((section) => {
      const start = Math.max(0, range.start - offset)
      const end = Math.max(0, Math.min(section.rows.length, range.end - offset))
      const rows = section.state === 'available' ? section.rows.slice(start, end) : []
      offset += section.rows.length
      return { ...section, rows, matchCount: section.rows.length }
    })
  }, [searchedSections, range.start, range.end])
  const selectedEntry = view.sections.flatMap(section => section.rows.map(row => ({ section, row })))
    .find(entry => entry.row.key === selectedKey)
  const selected = selectedEntry?.row
  const changeQuery = (value: string): void => { setQuery(value); setPage(1); setSelectedKey(undefined) }
  const changeCategory = (next: CategoryFilter): void => { setCategory(next); setPage(1); setSelectedKey(undefined) }
  const changePage = useCallback((next: number) => {
    if (!Number.isInteger(next) || next < 1 || next > range.pageCount) return
    setPage(next)
    setSelectedKey(undefined)
  }, [range.pageCount])
  if (!view.hasPersonalField) {
    return <section className={css.personalCompact} aria-label="我的事项">
      <header className={css.personalCompactHead}>
        <div>
          <h2>我的事项</h2>
          <span>个人任务、风险、门禁与里程碑</span>
        </div>
        <MissingValue status="pending" source={PERSONAL_SOURCE} />
      </header>
      <p className={css.muted}>当前工作台未返回个人待办明细；可经上方「快捷办理」直接进入我的任务、我的风险、我的门禁或我的里程碑办理。</p>
      <ProjectAssistant title="我的事项" prompts={DEFAULT_PROMPTS} onAskAssistant={onAskAssistant} />
    </section>
  }
  return <div className={css.personalWorkbench}>
    {view.statsAvailable && <section className={css.section} aria-label="我的任务统计">
      <h3>任务统计</h3>
      <div className={css.statsGrid}>
        {view.stats.map(item => <div key={item.label} className={css.statCard}>
          <span>{item.label}</span>
          {item.value === undefined ? <MissingValue status="pending" source={PERSONAL_SOURCE} /> : <strong>{item.value}</strong>}
        </div>)}
      </div>
    </section>}
    <div className={css.split}>
      <section className={css.listPanel} aria-label="我的个人事项">
        <header className={css.panelHeader}>
          <h2>我的事项</h2>
          <span>任务、风险、门禁与里程碑 · 共 {totalRows} 项</span>
        </header>
        <div className={css.panelBody}>
          <div className={css.personalFilterBoard}>
            <div className={css.personalFilterRow}>
              <span className={css.personalFilterLabel}>事项类型</span>
              <div className={css.filterChips} role="group" aria-label="我的事项分类">
                {CATEGORIES.map(item => <button type="button" key={item} className={css.filterChip}
                  aria-pressed={category === item} onClick={() => { changeCategory(item) }}>{CATEGORY_LABELS[item]}</button>)}
              </div>
            </div>
            <div className={css.personalFilterRow}>
              <span className={css.personalFilterLabel}>搜索</span>
              <label className={css.personalSearch}>
                <input type="search" className={css.personalSearchInput} aria-label="搜索我的个人事项"
                  placeholder="按任务、项目、负责人或状态搜索" value={query}
                  onChange={(event) => { changeQuery(event.target.value) }} />
              </label>
            </div>
          </div>
          {pagedSections.length > 0 && <div className={css.personalTableHead} aria-hidden="true">
            <span>事项名称</span><span>事项类型</span><span>项目</span><span>事项说明</span><span>操作</span>
          </div>}
          {pagedSections.map((section) => {
            if (section.state === 'available' && section.matchCount > 0 && section.rows.length === 0) return null
            const noun = section.title.replace(/^我的/u, '')
            return <section key={section.key} className={css.section} aria-label={section.title}>
              <h3 className={css.groupTitle}>
                {section.title}{section.state === 'available' ? ` · ${section.matchCount}` : ''}
              </h3>
              {section.state === 'unavailable'
                ? <div className={css.missingBlock}>
                  <MissingValue status="pending" source={PERSONAL_SOURCE} />
                  <p className={css.muted}>当前工作台暂未返回{noun}事项，暂不能展示个人记录。</p>
                </div>
                : section.rows.length === 0
                  ? <p className={css.muted}>{query.trim() === '' ? `当前没有分配给你的${noun}。` : `没有匹配当前搜索的${noun}。`}</p>
                  : <div className={css.rows}>{section.rows.map(row => <div key={row.key} className={css.rowItem}>
                    <button type="button" className={css.rowButton} aria-pressed={selected?.key === row.key}
                      onClick={() => { setSelectedKey(row.key) }}>
                      <span className={css.tableNameCell}><strong>{row.title}</strong></span>
                      <span className={css.tableTypeCell}>{CATEGORY_LABELS[section.key]}</span>
                      <span className={css.tableProjectCell}>
                        {row.fields.find(field => field.label === '项目名称' || field.label === '项目')?.value ?? '— — —'}
                      </span>
                      <span className={css.tableDescCell}>{rowSummary(row) === '' ? '— — —' : rowSummary(row)}</span>
                    </button>
                    {onNavigate !== undefined && <button type="button" className={css.rowDrill}
                      aria-label={personalSectionActionLabel(section.key)} title={personalSectionActionLabel(section.key)}
                      onClick={() => { onNavigate(personalRowNavigation(section.key, row, projects)) }}>办理</button>}
                  </div>)}</div>}
            </section>
          })}
          {range.pageCount > 1 && <div className={css.paginationRow}>
            <span className={css.muted}>每页最多 10 项 · 第 {range.page} / {range.pageCount} 页</span>
            <RecordPagination page={range.page} pageCount={range.pageCount} canGoNext={range.page < range.pageCount}
              resource="record" t={t} onPage={changePage} ariaLabel="我的事项分页" />
          </div>}
        </div>
      </section>
      <aside className={css.detailPanel} aria-label="个人事项详情">
        <header className={css.panelHeader}>
          <h2>{selected?.title ?? '个人事项详情'}</h2>
          <span>{selected === undefined ? '我的事项' : '已带入当前个人事项'}</span>
        </header>
        <div className={css.panelBody}>
          {selected === undefined
            ? <p className={css.muted}>选择左侧个人事项查看字段与项目助手。</p>
            : <>
              <dl className={css.fields}>{selected.fields.map(field => <div key={field.label}>
                <dt>{field.label}</dt>
                <dd>{field.value === undefined ? <MissingValue status="pending" source={PERSONAL_SOURCE} /> : field.value}</dd>
              </div>)}</dl>
              {onNavigate !== undefined && selectedEntry !== undefined && <button type="button" className={css.detailAction}
                onClick={() => { onNavigate(personalRowNavigation(selectedEntry.section.key, selectedEntry.row, projects)) }}>
                {personalSectionActionLabel(selectedEntry.section.key)}
              </button>}
            </>}
          <ProjectAssistant title={selected?.title ?? '我的事项'} prompts={DEFAULT_PROMPTS}
            context={selected?.context} onAskAssistant={onAskAssistant} />
        </div>
      </aside>
    </div>
  </div>
}
