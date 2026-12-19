/** 人力运营总览：顶部 KPI、两栏真实数据图表、用工关注与资源入口。 */
import type { ReactNode } from 'react'
import {
  IconCheckCircleOutlineRegular,
  IconClockOutlineRegular,
  IconFilesDiffOutlineRegular,
  IconGaugeOutlineRegular,
  IconListPenOutlineRegular,
  IconRefreshOutlineRegular,
  IconUsersOutlineRegular,
  IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { ChartView } from '../../charts/ChartView.tsx'
import type { HumanBoard, HumanRecordItem } from './model.ts'
import { humanOpsCharts, humanOpsFocuses, humanOpsKpis, humanOpsShortcuts } from './home-ops-viewmodel.ts'
import type { HrTabId } from './hr-resource-model.ts'
import css from './human-ops-overview.module.css'

const KPI_ICONS: Readonly<Record<string, ReactNode>> = {
  headcount: <IconUsersOutlineRegular size={18} aria-hidden />,
  'pending-onboard': <IconClockOutlineRegular size={18} aria-hidden />,
  probation: <IconGaugeOutlineRegular size={18} aria-hidden />,
  regular: <IconCheckCircleOutlineRegular size={18} aria-hidden />,
  changing: <IconRefreshOutlineRegular size={18} aria-hidden />,
  resigning: <IconListPenOutlineRegular size={18} aria-hidden />,
  'departures-month': <IconFilesDiffOutlineRegular size={18} aria-hidden />,
  'changes-month': <IconWarningTriangleOutlineRegular size={18} aria-hidden />,
}

/**
 * 渲染人力运营总览；所有指标来自生命周期概览与单据计数，缺数保持占位。
 * @param props - 看板模型、单据计数、加载/失败状态与资源跳转回调。
 * @returns 人力运营总览页面。
 */
export function HomeMineView({ board, records, loading = false, error = false, onOpen }: {
  readonly board: HumanBoard
  readonly records?: readonly HumanRecordItem[] | undefined
  readonly loading?: boolean | undefined
  readonly error?: boolean | undefined
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
}) {
  const kpis = humanOpsKpis(board)
  const focuses = humanOpsFocuses(board)
  const charts = humanOpsCharts(board, records)
  const shortcuts = humanOpsShortcuts(records)
  const open = (tab: HrTabId, resource: string | undefined): void => { onOpen?.(tab, resource) }
  return <div className={css.root} aria-label="人力运营总览">
    {error && <p className={css.alert} role="alert">员工生命周期概览读取失败，请刷新重试。</p>}
    <section className={css.section} aria-label="人力关键指标">
      <header className={css.sectionHeader}>
        <div>
          <h2>人员与用工概览</h2>
          <span>数据来源：员工生命周期概览（A）</span>
        </div>
        {loading && <span className={css.loading}>正在读取生命周期概览…</span>}
      </header>
      <div className={css.kpiGrid}>
        {kpis.map(kpi => <button type="button" key={kpi.id} className={css.kpiCard} data-tone={kpi.tone}
          disabled={onOpen === undefined} onClick={() => { open(kpi.tab, kpi.resource) }}>
          <span className={css.kpiIcon} aria-hidden>{KPI_ICONS[kpi.id] ?? <IconUsersOutlineRegular size={18} aria-hidden />}</span>
          <span className={css.kpiLabel}>{kpi.label}</span>
          <strong className={css.kpiValue}>{kpi.value ?? '— — —'}</strong>
          <small className={css.kpiDetail}>
            {kpi.value === undefined
              ? (loading ? '正在读取 · 来源：员工生命周期概览' : kpi.missingNote)
              : kpi.detail}
          </small>
        </button>)}
      </div>
    </section>
    <div className={css.chartGrid}>
      {charts.map(chart => <section key={chart.id} className={css.panel} aria-label={chart.title}>
        <header className={css.panelHeader}>
          <h2>{chart.title}</h2>
          <span>{chart.note}</span>
        </header>
        {chart.spec !== undefined
          ? <div className={css.chart}><ChartView spec={chart.spec} /></div>
          : <p className={css.empty}>{loading ? '正在读取数据…' : chart.empty}</p>}
      </section>)}
    </div>
    <div className={css.bottomGrid}>
      <section className={css.panel} aria-label="岗位公共关注">
        <header className={css.panelHeader}>
          <h2>岗位公共关注</h2>
          <span>非个人待办 · 来自员工生命周期概览</span>
        </header>
        <div className={css.focusGrid}>
          {focuses.map(focus => <button type="button" key={focus.key} className={css.focusCard}
            data-tone={focus.tone} disabled={onOpen === undefined}
            onClick={() => { open(focus.tab, focus.resource) }}>
            <span>{focus.label}</span>
            <strong>{focus.value}</strong>
            <small>{focus.pending ? '接口就绪 · 待抓样 · 来源：员工生命周期概览' : focus.note}</small>
          </button>)}
        </div>
        <p className={css.pendingNote}>
          <span className={css.tag} data-tone="warn">B · 字段待确认</span>
          个人待办归属字段（负责人、经办人、审批人）与逐资源权限规则待后台确认，当前不展示个人待办列表，也不用公共指标代替个人待办。
        </p>
      </section>
      <section className={css.panel} aria-label="资源入口">
        <header className={css.panelHeader}>
          <h2>资源入口</h2>
          <span>进入各单据台账查看明细</span>
        </header>
        <div className={css.shortcutsGrid}>
          {shortcuts.map(shortcut => <button type="button" key={shortcut.id} className={css.shortcut}
            disabled={onOpen === undefined} onClick={() => { open(shortcut.tab, shortcut.resource) }}>
            <span>{shortcut.label}</span>
            <strong>{shortcut.count}</strong>
            <small>查看台账</small>
          </button>)}
        </div>
      </section>
    </div>
  </div>
}
