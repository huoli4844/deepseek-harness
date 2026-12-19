/** 人力中心展示层：按后台概览展示员工结构与近期人员变更趋势，不发起请求。 */
import { ChartView } from '../../charts/ChartView.tsx'
import type { ChartSpec } from '../../charts/model.ts'
import { HumanMetrics } from './HumanMetrics.tsx'
import type { HumanBoard, HumanDistributionPoint, HumanEventTrendPoint, HumanRecordItem } from './model.ts'
import css from './human-center.module.css'

function workforceChart(points: readonly HumanDistributionPoint[] | undefined): ChartSpec | undefined {
  if (points === undefined || points.every(point => point.count === 0)) return undefined
  return { kind: 'bar', title: '在职人员结构', unit: '人', stacked: false,
    data: { labels: points.map(point => point.label),
      series: [{ name: '人数', values: points.map(point => point.count) }] } }
}

function changeTrendChart(points: readonly HumanEventTrendPoint[] | undefined): ChartSpec | undefined {
  if (points === undefined || points.length === 0) return undefined
  return { kind: 'line', title: '近期人员变更趋势', unit: '人',
    data: { labels: points.map(point => point.date.slice(5)),
      series: [{ name: '变更人数', values: points.map(point => point.count) }] } }
}

/** 人力中心纯展示页，空态说明具体缺失的接口数据。 */
export function HumanScreen({ board, records, loading, recordsLoading, error, showMetrics = true, section = 'all' }: {
  readonly section?: 'all' | 'people' | 'records'
  readonly showMetrics?: boolean
  readonly board: HumanBoard
  readonly records: readonly HumanRecordItem[]
  readonly loading: boolean
  readonly recordsLoading: boolean
  readonly error: boolean
}) {
  const structure = workforceChart(board.workforce)
  const changeTrend = changeTrendChart(board.eventTrend)
  return <>
    {showMetrics && <HumanMetrics cards={board.cards} />}
    {error && <p className={css.error} role="alert">员工生命周期概览读取失败，请刷新重试。</p>}
    {section !== 'records' && <div className={css.analysis}>
      <section className={css.panel} aria-label="在职人员结构">
        <header><h2>在职人员结构</h2><span>按员工生命周期状态</span></header>
        {structure ? <div className={css.chart}><ChartView spec={structure} /></div>
          : <p className={css.empty}>{loading ? '正在加载人员结构…' : '暂无可展示的员工状态数据'}</p>}
      </section>
      <section className={css.panel} aria-label="近期人员变更趋势">
        <header><h2>近期人员变更趋势</h2><span>按生命周期最近变更日期统计人数</span></header>
        {changeTrend ? <div className={css.chart}><ChartView spec={changeTrend} /></div>
          : <p className={css.empty}>{loading ? '正在加载变更趋势…' : '暂无可展示的人员变更趋势'}</p>}
      </section>
    </div>}
    {section !== 'people' && <section className={css.panel} aria-label="人力业务单据概览">
      <header><h2>人力业务单据概览</h2><span>各类单据的记录数</span></header>
      {records.length ? <div className={css.records}>
        {records.map(item => <div className={css.record} key={item.label}>
          <span>{item.label}</span><strong>{item.state === 'ready' ? item.total?.toLocaleString('zh-CN') : '—'}</strong>
          {item.state !== 'ready' && <small>{item.state === 'denied' ? '权限受限' : '读取失败'}</small>}
        </div>)}
      </div> : <p className={css.empty}>{recordsLoading ? '正在加载业务单据…' : '暂无可展示的单据统计'}</p>}
    </section>}
  </>
}
