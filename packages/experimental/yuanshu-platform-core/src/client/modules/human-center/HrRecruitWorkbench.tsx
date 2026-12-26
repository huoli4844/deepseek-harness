/** 招聘与配置工作台：按内容高度均衡配对展示指标带、待办与面试队列、漏斗与渠道摘要。 */
import { useMemo } from 'react'
import { ChartView } from '../../charts/ChartView.tsx'
import { hrRecruitWorkbench } from './hr-recruit-workbench-viewmodel.ts'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import { beijingDateText } from './hr-workbench-viewmodel.ts'
import hcCss from './human-center.module.css'
import chartCss from './human-ops-overview.module.css'
import css from './human-workbench.module.css'
import layout from './human-workbench-layout.module.css'

const RECRUIT_RESOURCES = ['candidates', 'applications', 'interviews', 'offers'] as const
const RESOURCE_LABELS: Readonly<Record<string, string>> = {
  candidates: '候选人', applications: '岗位应聘记录', interviews: '面试安排', offers: '录用单',
}

/**
 * 渲染招聘与配置工作台概览。
 * @param props - 后台人力 schema 映射与可选的今天日期。
 * @returns 招聘工作台概览。
 */
export function HrRecruitWorkbench({ schemaMap, today }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
}) {
  const { parts, loading } = useHrOverviewRows(RECRUIT_RESOURCES)
  const openRecord = useHrOpenRecord()
  const todayText = today ?? beijingDateText()
  const rows = useMemo<Readonly<Record<string, readonly HrRecordRow[] | undefined>>>(() =>
    Object.fromEntries(Object.entries(parts).flatMap(([resource, part]) =>
      (part.state === 'ready' ? [[resource, part.rows]] : []))), [parts])
  const model = useMemo(() => hrRecruitWorkbench({ rows, schemaMap, today: todayText }),
    [rows, schemaMap, todayText])
  const unavailable = overviewPartNotice(parts, RESOURCE_LABELS, '部分招聘数据不可用')
  const readyCount = Object.values(parts).filter(part => part.state === 'ready').length
  return <div className={css.root} data-recruit-workbench="true">
    <section className={layout.kpiSection} aria-label="招聘工作台关键指标">
      <div className={layout.metaRow}>
        <span className={layout.notice}>候选人 → 应聘记录 → 面试 → 录用单；数据来自当前账号可见单据</span>
        {loading && <span className={layout.notice}>正在读取招聘单据…</span>}
      </div>
      {unavailable !== undefined && readyCount === 0
        ? <p className={css.message} role="alert">{unavailable}</p>
        : <div className={hcCss.hrIntroGrid}>
          {model.kpis.map(kpi => <div key={kpi.id} className={hcCss.hrIntroStat}
            data-tone={kpi.tone === 'warn' ? 'warn' : kpi.tone === 'primary' ? 'accent' : undefined}>
            <span>{kpi.label}</span>
            <strong>{kpi.value ?? '— — —'}</strong>
            <small>{kpi.value === undefined ? (loading ? '正在读取…' : '来源：未取得数据') : kpi.detail}</small>
          </div>)}
        </div>}
      {unavailable !== undefined && readyCount > 0 && <p className={css.message}>{unavailable}</p>}
    </section>
    <div className={layout.bottomGrid}>
      <section className={css.panel} aria-label="招聘今日待办">
        <header className={css.panelHeader}>
          <div>
            <h2>今日待办</h2>
            <span>待跟进面试与待处理录用单</span>
          </div>
          {readyCount > 0 && <span className={layout.cardMeta}>
            <span className={layout.pill}>共 {String(model.todoCount)} 项</span>
          </span>}
        </header>
        {model.todo.length === 0
          ? <p className={css.message}>{loading ? '正在读取面试与录用单…' : '暂无待处理的面试或录用单。'}</p>
          : <div className={css.tableWrap}>
            <table className={`${css.table} ${layout.actionTable}`}>
              <thead><tr><th>类型</th><th>对象</th><th>事项</th><th>操作</th></tr></thead>
              <tbody>{model.todo.map(item => <tr key={item.key}>
                <td><span className={css.exceptionLabel}>{item.type}</span></td>
                <td>{item.object}</td>
                <td>{item.detail}</td>
                <td><button type="button" className={css.exceptionAction}
                  disabled={openRecord === undefined}
                  onClick={() => { openRecord?.(item.resource, item.keyword) }}>查看单据</button></td>
              </tr>)}</tbody>
            </table>
          </div>}
      </section>
      <section className={css.panel} aria-label="本周面试">
        <header className={css.panelHeader}>
          <div>
            <h2>本周面试</h2>
            <span>未来 7 天状态为已安排的面试</span>
          </div>
        </header>
        {model.interviews.length === 0
          ? <p className={css.message}>{loading ? '正在读取面试安排…' : '本周暂无待进行面试。'}</p>
          : <ul className={css.calendarList}>
            {model.interviews.map(item => <li key={item.key} className={css.calendarItem}>
              <span className={css.calendarDate}>{item.time?.slice(5) ?? '—'}</span>
              <span className={css.calendarKind}>面试</span>
              <span className={css.calendarText}>
                <span className={css.calendarTitle}>{item.title}</span>
                <span className={css.calendarDetail}>{item.detail}</span>
              </span>
              <button type="button" className={css.eventAction} disabled={openRecord === undefined}
                onClick={() => { openRecord?.('interviews', item.keyword) }}>查看</button>
            </li>)}
          </ul>}
      </section>
    </div>
    <div className={layout.bottomGrid}>
      <section className={css.panel} aria-label="招聘漏斗">
        <header className={css.panelHeader}>
          <div>
            <h2>招聘漏斗</h2>
            <span>按岗位应聘记录当前阶段统计</span>
          </div>
        </header>
        {model.funnel !== undefined
          ? <div className={chartCss.chart}><ChartView spec={model.funnel} /></div>
          : <p className={css.message}>{loading ? '正在读取应聘记录…' : '暂无岗位应聘记录，暂无法绘制招聘漏斗。'}</p>}
      </section>
      <section className={css.panel} aria-label="渠道效果">
        <header className={css.panelHeader}>
          <div>
            <h2>渠道效果</h2>
            <span>按候选人招聘来源统计当前可见候选人</span>
          </div>
        </header>
        {model.channelNote !== undefined && <p className={css.message}>{model.channelNote}</p>}
        {model.channels.length > 0 && <div className={css.tableWrap}>
          <table className={css.table}>
            <thead><tr><th>招聘来源</th><th>候选人数</th><th>占比</th></tr></thead>
            <tbody>{model.channels.map(channel => <tr key={channel.name}>
              <td>{channel.name}</td>
              <td>{channel.count}</td>
              <td>{channel.share ?? '— — —'}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>
    </div>
  </div>
}
