/** 航宇双厂经营视图：按后台测算结果展示订单、毛利和成本来源。 */
import { useEffect, useState } from 'react'
import type { CostOverview } from './cost-model.ts'
import { loadCostOverview } from './cost-source.ts'
import type { CostFilter, CostSortKey } from './cost-viewmodel.ts'
import { businessTime, costMixForOrders, money, plantName, selectCostOrders, summarizeCostOrders } from './cost-viewmodel.ts'
import css from './cost-dashboard.module.css'

/** 首批动态经营页，只展示数据库支持的模拟事实。 */
export function CostDashboard() {
  const [data, setData] = useState<CostOverview | null>(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [filter, setFilter] = useState<CostFilter>({ plant: null, phase: 'active' })
  useEffect(() => {
    const controller = new AbortController()
    loadCostOverview(controller.signal).then((result) => {
      setData(result)
      setError('')
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '数据加载失败。')
    })
    return () => { controller.abort() }
  }, [reload])

  if (error) return <div className={css.state}>{error}<button type="button" onClick={() => { setReload(value => value + 1) }}>重试</button></div>
  if (!data) return <div className={css.state}>正在查询航宇数据库并计算双厂成本…</div>
  const orders = selectCostOrders(data, filter)
  const detail = orders.find(order => order.order_no === selected)
  const summary = summarizeCostOrders(orders)
  const sort = (key: CostSortKey): void => {
    setFilter(value => ({ ...value, sortKey: key,
      sortDirection: value.sortKey === key && value.sortDirection !== 'desc' ? 'desc' : 'asc' }))
  }
  const heading = (label: string, key: CostSortKey) => <button type="button" className={css.sortButton}
    title={`按${label}排序`} onClick={() => { sort(key) }}>{label}{filter.sortKey === key ? filter.sortDirection === 'desc' ? ' ↓' : ' ↑' : ''}</button>
  return <div className={css.dashboard}>
    <header className={css.heading}>
      <div><h1>双厂热气胀订单测算</h1><p>按所选订单计算收入、成本和毛利；均为演示测算</p></div>
      <div className={css.status}><span>演示测算</span><span>参数集 {data.driver_set}</span>
        <button type="button" onClick={() => { setReload(value => value + 1) }}>刷新</button></div>
    </header>
    <div className={css.filters} aria-label="经营测算筛选">
      <label>工厂 <select value={filter.plant ?? ''} onChange={(event) => {
        setFilter(value => ({ ...value, plant: event.target.value || null })); setSelected(null)
      }}><option value="">全部工厂</option>{data.plants.map(plant => <option key={plant.code} value={plant.code}>{plant.name}</option>)}</select></label>
      <label>订单阶段 <select value={filter.phase} onChange={(event) => {
        const phase = event.target.value
        if (phase === 'active' || phase === 'completed' || phase === 'all') setFilter(value => ({ ...value, phase }))
        setSelected(null)
      }}><option value="active">在制</option><option value="completed">已完成</option><option value="all">全部</option></select></label>
      <span>当前范围 {orders.length} 单 · 结果为模拟测算，非财务实绩</span>
    </div>
    <section className={css.metrics} aria-label="所选订单经营指标">
      <div><span>所选订单</span><strong>{summary.orderCount}</strong><small>单</small></div>
      <div><span>订单数量</span><strong>{money(summary.quantity)}</strong><small>件</small></div>
      <div><span>测算收入</span><strong>{money(summary.revenue)}</strong><small>元</small></div>
      <div><span>测算成本</span><strong>{money(summary.estimatedCost)}</strong><small>元</small></div>
      <div><span>测算毛利</span><strong>{money(summary.grossProfit)}</strong><small>元</small></div>
      <div><span>测算毛利率</span><strong>{summary.grossMargin === null ? '—' : `${money(summary.grossMargin)}%`}</strong></div>
    </section>
    <div className={css.columns}>
      <section className={css.card}><h2>双厂在制概况 · 全部工厂</h2><div className={css.plants}>
        {data.plants.map(plant => <article key={plant.code}>
          <div className={css.plantHeading}><strong>{plant.name}</strong><span>{plant.order_count} 单在制</span></div>
          <div className={css.plantStats}><div>在手件数 <b>{money(plant.quantity)}</b></div>
            <div>预计收入 <b>{money(plant.revenue)} 元</b></div>
            <div>预计毛利 <b>{money(plant.gross_profit)} 元</b></div>
            <div>预计毛利率 <b>{plant.gross_margin === null ? '—' : `${money(plant.gross_margin)}%`}</b></div></div>
          <small>年度产能版本：{money(plant.annual_capacity)} 件</small>
        </article>)}
      </div></section>
      <section className={css.card}><h2>所选订单成本结构</h2><div className={css.mix}>
        {costMixForOrders(orders).map(item => <div key={item.name} className={css.mixRow}>
          <span>{item.name}</span><div className={css.track}><i style={{ width: `${item.share}%` }} /></div>
          <b>{money(item.value)} 元</b><small>{money(item.share)}%</small>
        </div>)}
      </div></section>
    </div>
    <section className={css.card}><div className={css.tableHeading}><h2>订单成本与毛利</h2><span>点击订单查看测算分项</span></div>
      <div className={css.tableScroll}><table><thead><tr><th>{heading('订单', 'order_no')}</th>
        <th>{heading('客户 / 产品', 'customer')}</th><th>{heading('工厂', 'plant')}</th>
        <th>{heading('数量', 'quantity')}</th><th>{heading('单价', 'unit_price')}</th>
        <th>{heading('单件成本', 'unit_cost')}</th><th>{heading('测算毛利', 'gross_profit')}</th>
        <th>{heading('毛利率', 'gross_margin')}</th><th>{heading('交期', 'due_date')}</th></tr></thead><tbody>
        {orders.map(order => <tr key={order.order_no} onClick={() => { setSelected(order.order_no) }}
          className={selected === order.order_no ? css.selected : undefined} tabIndex={0}
          onKeyDown={(event) => { if (event.key === 'Enter') setSelected(order.order_no) }}>
          <td title={order.order_no}>{order.order_no}</td><td title={`${order.customer} / ${order.product}`}>{order.customer}<br /><small>{order.product}</small></td>
          <td title={plantName(data, order.plant)}>{plantName(data, order.plant)}</td>
          <td title={String(order.quantity)}>{money(order.quantity)}</td>
          <td>{money(order.unit_price)}</td><td>{money(order.unit_cost)}</td>
          <td>{money(order.gross_profit)}</td><td>{order.gross_margin === null ? '—' : `${money(order.gross_margin)}%`}</td>
          <td>{order.due_date ?? '—'}</td></tr>)}
      </tbody></table>{orders.length === 0 && <p className={css.empty}>当前筛选范围内没有订单。</p>}</div>
    </section>
    {detail && <section className={css.card}><h2>{detail.order_no} · 成本依据</h2>
      <div className={css.detail}><div><h3>生命周期阶段 · 单件元</h3>
        {Object.entries(detail.cost_stages).map(([code, value]) => <p key={code}><span>{code}</span><b>{money(value)}</b></p>)}
      </div><div><h3>成本项目 · 单件元</h3>
        {Object.entries(detail.cost_items).map(([code, value]) => <p key={code}><span>{code}</span><b>{money(value)}</b></p>)}
      </div></div>
    </section>}
    <footer className={css.footer}>演示数据集 {data.dataset_code} v{data.dataset_version} · {data.data_kind === 'simulation' ? '模拟测算' : data.data_kind} · 数据时间 {businessTime(data.as_of_at)}</footer>
  </div>
}
