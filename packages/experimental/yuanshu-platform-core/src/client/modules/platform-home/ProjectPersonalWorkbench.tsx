/** 我的工作台容器：只消费工作台返回的个人字段，缺失时明确说明，不把项目聚合指标当作个人待办。 */
import { useMemo, useState } from 'react'
import type { ProjectHome } from './project-home-model.ts'
import type { PersonalRow } from './project-workbench-model.ts'
import { PERSONAL_SOURCE, personalWorkbenchView } from './project-workbench-viewmodel.ts'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import { ProjectAssistant } from './ProjectAssistant.tsx'
import css from './project-workbench.module.css'

const DEFAULT_PROMPTS = ['汇总当前项目/任务风险', '生成项目周报草稿'] as const
const TITLE_LABELS = new Set(['任务名称', '风险事项', '门禁名称', '里程碑'])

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
 * 渲染我的工作台：个人任务、风险、门禁、里程碑列表与详情。
 * @param props - 工作台首页数据与工作台助手回调。
 * @returns 个人工作台子页签内容。
 */
export function ProjectPersonalWorkbench({ home, onAskAssistant }: {
  readonly home: ProjectHome
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
}) {
  const view = useMemo(() => personalWorkbenchView(home), [home])
  const [selectedKey, setSelectedKey] = useState<string>()
  const [query, setQuery] = useState('')
  const sections = useMemo(() => view.sections.map(section => ({
    ...section,
    rows: section.rows.filter(row => matchesRow(row, query)),
  })), [view.sections, query])
  const visibleCount = sections.reduce((total, section) => total + section.rows.length, 0)
  const selected = sections.flatMap(section => section.rows).find(row => row.key === selectedKey)
  if (!view.hasPersonalField) {
    return <div className={css.personalWorkbench}>
      <section className={css.notice} aria-label="我的工作台">
        <header className={css.noticeHead}><h2>我的工作台</h2><span className={css.badge} data-status="pending">字段待定</span></header>
        <p className={css.noticeLead}>当前岗位投影未返回个人任务、风险、门禁或里程碑字段</p>
        <p className={css.noticeText}>上方总览仅展示项目卡聚合指标与项目进度，不把它们当作个人待办，也不展示虚构的个人事项。项目整体指标可在「项目分析」查看，项目明细请在「项目总览」查看。</p>
        <div className={css.missingBlock}><MissingValue status="pending" source={PERSONAL_SOURCE} /></div>
      </section>
      <ProjectAssistant title="我的工作台" prompts={DEFAULT_PROMPTS} onAskAssistant={onAskAssistant} />
    </div>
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
          <h2>我的工作台</h2>
          <span>任务、风险、门禁与里程碑 · 共 {visibleCount} 项</span>
        </header>
        <div className={css.panelBody}>
          <div className={css.personalTools}>
            <label className={css.personalSearch}>
              <span>搜索</span>
              <input type="search" className={css.personalSearchInput} aria-label="搜索我的个人事项"
                placeholder="按任务、项目、负责人或状态搜索" value={query}
                onChange={(event) => { setQuery(event.target.value); setSelectedKey(undefined) }} />
            </label>
          </div>
          {sections.map(section => <section key={section.key} className={css.section} aria-label={section.title}>
            <h3 className={css.groupTitle}>
              {section.title}{section.state === 'available' ? ` · ${section.rows.length}` : ''}
            </h3>
            {section.state === 'unavailable'
              ? <div className={css.missingBlock}>
                <MissingValue status="pending" source={PERSONAL_SOURCE} />
                <p className={css.muted}>岗位投影未返回{section.title.replace(/^我的/u, '')}字段，暂不能展示个人事项。</p>
              </div>
              : section.rows.length === 0
                ? <p className={css.muted}>{query.trim() === '' ? '当前没有分配给你的' : '没有匹配当前搜索的'}{section.title.replace(/^我的/u, '')}。</p>
                : <div className={css.rows}>{section.rows.map(row => <button type="button" key={row.key}
                  className={css.rowButton} aria-pressed={selected?.key === row.key}
                  onClick={() => { setSelectedKey(row.key) }}>
                  <strong>{row.title}</strong>
                  {rowSummary(row) !== '' && <small>{rowSummary(row)}</small>}
                </button>)}</div>}
          </section>)}
        </div>
      </section>
      <aside className={css.detailPanel} aria-label="个人事项详情">
        <header className={css.panelHeader}>
          <h2>{selected?.title ?? '个人事项详情'}</h2>
          <span>{selected === undefined ? '我的工作台' : '已带入当前个人事项'}</span>
        </header>
        <div className={css.panelBody}>
          {selected === undefined
            ? <p className={css.muted}>选择左侧个人事项查看字段与项目助手。</p>
            : <dl className={css.fields}>{selected.fields.map(field => <div key={field.label}>
              <dt>{field.label}</dt>
              <dd>{field.value === undefined ? <MissingValue status="pending" source={PERSONAL_SOURCE} /> : field.value}</dd>
            </div>)}</dl>}
          <ProjectAssistant title={selected?.title ?? '我的工作台'} prompts={DEFAULT_PROMPTS}
            context={selected?.context} onAskAssistant={onAskAssistant} />
        </div>
      </aside>
    </div>
  </div>
}
