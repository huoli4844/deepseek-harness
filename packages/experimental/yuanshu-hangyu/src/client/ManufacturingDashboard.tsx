/** 航宇制造运营容器：加载同版本概览并查询所选订单的追溯链。 */
import { useEffect, useState } from 'react'
import type { ManufacturingOrderDetail as OrderDetail, ManufacturingOrderPage, ManufacturingOverview } from './manufacturing-model.ts'
import { loadManufacturingOrderDetail, loadManufacturingOrderPage, loadManufacturingOverview } from './manufacturing-source.ts'
import { businessTime } from './cost-viewmodel.ts'
import { ManufacturingOrderDetail } from './ManufacturingOrderDetail.tsx'
import type { ManufacturingEventSortKey, ManufacturingOrderSortKey } from './manufacturing-viewmodel.ts'
import { manufacturingEvents, manufacturingStatus } from './manufacturing-viewmodel.ts'
import css from './cost-dashboard.module.css'

/** 根据当前数据集展示可勾稽的制造执行状态。 */
export function ManufacturingDashboard({ mode = 'manufacturing' }: { readonly mode?: 'manufacturing' | 'brain' }) {
  const [data, setData] = useState<ManufacturingOverview | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null)
  const [detail, setDetail] = useState<OrderDetail | null>(null)
  const [detailError, setDetailError] = useState('')
  const [detailReload, setDetailReload] = useState(0)
  const [orderStatus, setOrderStatus] = useState('')
  const [orderKeywordDraft, setOrderKeywordDraft] = useState('')
  const [orderKeyword, setOrderKeyword] = useState('')
  const [orderPage, setOrderPage] = useState(1)
  const [pageJump, setPageJump] = useState('1')
  const [orderList, setOrderList] = useState<ManufacturingOrderPage | null>(null)
  const [orderListError, setOrderListError] = useState('')
  const [eventSeverity, setEventSeverity] = useState('')
  const [orderSort, setOrderSort] = useState<{ readonly key: ManufacturingOrderSortKey; readonly direction: 'asc' | 'desc' }>(
    { key: 'code', direction: 'asc' })
  const [eventSort, setEventSort] = useState<{ readonly key: ManufacturingEventSortKey; readonly direction: 'asc' | 'desc' }>(
    { key: 'code', direction: 'asc' })
  useEffect(() => {
    const controller = new AbortController()
    loadManufacturingOverview(controller.signal).then((result) => {
      setData(result)
      setError('')
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '制造数据加载失败。')
    })
    return () => { controller.abort() }
  }, [reload])
  useEffect(() => {
    if (mode !== 'manufacturing') return
    const controller = new AbortController()
    setOrderList(null)
    setOrderListError('')
    loadManufacturingOrderPage({ page: orderPage, pageSize: 10, keyword: orderKeyword,
      status: orderStatus, sortBy: orderSort.key, sortDir: orderSort.direction }, controller.signal)
      .then((result) => { setOrderList(result) }).catch((cause: unknown) => {
        if (!controller.signal.aborted) setOrderListError(cause instanceof Error ? cause.message : '订单列表加载失败。')
      })
    return () => { controller.abort() }
  }, [mode, reload, orderPage, orderKeyword, orderStatus, orderSort])
  useEffect(() => {
    if (selectedOrder === null) return
    const controller = new AbortController()
    setDetail(null)
    setDetailError('')
    loadManufacturingOrderDetail(selectedOrder, controller.signal).then(setDetail).catch((cause: unknown) => {
      if (!controller.signal.aborted) setDetailError(cause instanceof Error ? cause.message : '订单详情加载失败。')
    })
    return () => { controller.abort() }
  }, [selectedOrder, reload, detailReload])
  if (error) return <div className={css.state}>{error}<button type="button" onClick={() => { setReload(value => value + 1) }}>重试</button></div>
  if (!data) return <div className={css.state}>正在查询航宇制造数据…</div>
  const orders = orderList?.items ?? []
  const totalPages = orderList === null ? 0 : Math.ceil(orderList.total / orderList.page_size)
  const events = manufacturingEvents(data, eventSort.key, eventSort.direction, eventSeverity)
  const statuses = [...new Set(data.orders.map(order => order.status))]
  const severities = [...new Set(data.events.map(event => event.severity))]
  const orderHeading = (label: string, key: ManufacturingOrderSortKey) => <button type="button" className={css.sortButton}
    title={`按${label}排序`} onClick={() => {
      setOrderSort(value => ({ key, direction: value.key === key && value.direction === 'asc' ? 'desc' : 'asc' }))
      setOrderPage(1); setPageJump('1'); setSelectedOrder(null)
    }}>
    {label}{orderSort.key === key ? orderSort.direction === 'asc' ? ' ↑' : ' ↓' : ''}</button>
  const eventHeading = (label: string, key: ManufacturingEventSortKey) => <button type="button" className={css.sortButton}
    title={`按${label}排序`} onClick={() => { setEventSort(value => ({ key, direction: value.key === key && value.direction === 'asc' ? 'desc' : 'asc' })) }}>
    {label}{eventSort.key === key ? eventSort.direction === 'asc' ? ' ↑' : ' ↓' : ''}</button>
  return <div className={css.dashboard}>
    <header className={css.heading}><div><h1>{mode === 'brain' ? '制造事件与协同线索' : '订单与生产执行'}</h1>
      <p>{mode === 'brain' ? '当前显示事件线索，任务审批与执行回执尚未接入' : '订单、工单、设备来自同一演示数据集版本'}</p></div>
    <div className={css.status}><span>演示数据 v{data.dataset_version}</span>
      <button type="button" onClick={() => { setReload(value => value + 1) }}>刷新</button></div></header>
    {mode === 'brain' ? <section className={css.metrics} aria-label="演示事件指标">
      <div><span>业务事件</span><strong>{data.events.length}</strong><small>条</small></div>
      <div><span>预警事件</span><strong>{data.events.filter(event => event.severity === 'warning').length}</strong><small>条</small></div>
      <div><span>规则累计触发</span><strong>{data.rules.reduce((sum, rule) => sum + rule.trigger_count, 0)}</strong><small>次</small></div>
      <div><span>知识累计引用</span><strong>{data.knowledge.reduce((sum, item) => sum + item.cited_count, 0)}</strong><small>次</small></div>
      <div><span>数据集订单</span><strong>{data.counts.orders}</strong><small>单</small></div>
      <div><span>数据集工单</span><strong>{data.counts.work_orders}</strong><small>张</small></div>
    </section> : <section className={css.metrics} aria-label="制造运营指标">
      <div><span>客户订单</span><strong>{data.counts.orders}</strong><small>单</small></div>
      <div><span>生产工单</span><strong>{data.counts.work_orders}</strong><small>张</small></div>
      <div><span>工序段</span><strong>{data.counts.operations}</strong><small>道</small></div>
      <div><span>设备</span><strong>{data.counts.equipment}</strong><small>台</small></div>
      <div><span>订单件数</span><strong>{data.counts.order_quantity}</strong><small>件</small></div>
      <div><span>工单件数</span><strong>{data.counts.work_order_quantity}</strong><small>件</small></div>
    </section>}
    {mode === 'manufacturing' && <div className={css.columns}>
      <section className={css.card}><h2>工单状态</h2><div className={css.plants}>
        {Object.entries(data.work_order_status).map(([status, count]) => <article key={status}>
          <div className={css.plantHeading}><strong>{manufacturingStatus(status)}</strong><span>{count} 张</span></div>
        </article>)}
      </div></section>
      <section className={css.card}><h2>设备运行</h2><div className={css.plants}>
        {Object.entries(data.equipment_status).map(([status, count]) => <article key={status}>
          <div className={css.plantHeading}><strong>{manufacturingStatus(status)}</strong><span>{count} 台</span></div>
        </article>)}
      </div></section></div>}
    <section className={css.card}><div className={css.tableHeading}><h2>{mode === 'brain' ? '事件记录' : '客户订单与生产批次'}</h2>
      <span>{mode === 'brain' ? '当前仅展示事件，未形成审批回执闭环' : '点击订单查看工单与工序'}</span></div>
    <div className={css.filters}>{mode === 'brain'
      ? <label>事件级别 <select value={eventSeverity} onChange={(event) => { setEventSeverity(event.target.value) }}>
        <option value="">全部级别</option>{severities.map(value => <option key={value} value={value}>{manufacturingStatus(value)}</option>)}</select></label>
      : <><label>订单状态 <select value={orderStatus} onChange={(event) => {
        setOrderStatus(event.target.value); setOrderPage(1); setPageJump('1'); setSelectedOrder(null)
      }}><option value="">全部状态</option>{statuses.map(value => <option key={value} value={value}>{manufacturingStatus(value)}</option>)}</select></label>
      <form onSubmit={(event) => { event.preventDefault(); setOrderKeyword(orderKeywordDraft); setOrderPage(1); setPageJump('1'); setSelectedOrder(null) }}>
        <label>订单号或产品 <input value={orderKeywordDraft} maxLength={120}
          onChange={(event) => { setOrderKeywordDraft(event.target.value) }} /></label>
        <button type="submit">查询</button>
      </form></>}
    <span>当前显示 {mode === 'brain' ? events.length : orders.length} 条</span></div>
    {mode === 'manufacturing' && orderListError && <p role="alert" className={css.empty}>{orderListError}
      <button type="button" onClick={() => { setReload(value => value + 1) }}>重试</button></p>}
    {mode === 'manufacturing' && orderList === null && !orderListError && <p className={css.empty}>正在查询订单…</p>}
    <div className={css.tableScroll}><table><thead><tr>{mode === 'brain'
      ? <><th>{eventHeading('事件', 'code')}</th><th>{eventHeading('类型', 'type')}</th>
        <th>{eventHeading('级别', 'severity')}</th><th>{eventHeading('说明', 'description')}</th>
        <th>{eventHeading('来源', 'source')}</th></>
      : <><th>{orderHeading('订单', 'code')}</th><th>{orderHeading('产品', 'product')}</th>
        <th>{orderHeading('状态', 'status')}</th><th>{orderHeading('数量', 'quantity')}</th>
        <th>{orderHeading('关联工单', 'work_order_count')}</th><th>{orderHeading('说明', 'remark')}</th></>}</tr></thead><tbody>
      {mode === 'brain' ? events.map(event => <tr key={event.code}><td title={event.code}>{event.code}</td>
        <td title={event.type}>{event.type}</td><td title={manufacturingStatus(event.severity)}>{manufacturingStatus(event.severity)}</td>
        <td title={event.description}>{event.description}</td><td title={event.source ?? '—'}>{event.source ?? '—'}</td></tr>)
        : orders.map(order => <tr key={order.code} className={selectedOrder === order.code ? css.selected : undefined}
          tabIndex={0} onClick={() => { setSelectedOrder(order.code) }}
          onKeyDown={(event) => { if (event.key === 'Enter') setSelectedOrder(order.code) }}>
          <td title={order.code}>{order.code}</td><td title={order.product}>{order.product}</td>
          <td title={manufacturingStatus(order.status)}>{manufacturingStatus(order.status)}</td>
          <td title={String(order.quantity)}>{order.quantity}</td><td title={String(order.work_order_count)}>{order.work_order_count}</td>
          <td title={order.remark}>{order.remark}</td></tr>)}
    </tbody></table>{(mode === 'brain' ? events.length === 0 : orderList !== null && orders.length === 0)
      && <p className={css.empty}>当前筛选范围内没有记录。</p>}</div>
    {mode === 'manufacturing' && orderList !== null && <>
      <div className={css.totalCard}>订单档案总数 <strong>{orderList.total}</strong></div>
      <div className={css.pager}>
        <span>第 {orderList.page} / {totalPages || 1} 页</span>
        <button type="button" disabled={orderPage <= 1} onClick={() => {
          setOrderPage(value => value - 1); setPageJump(String(orderPage - 1)); setSelectedOrder(null)
        }}>上一页</button>
        {Array.from({ length: Math.min(10, totalPages - Math.floor((orderPage - 1) / 10) * 10) }, (_, index) => {
          const page = Math.floor((orderPage - 1) / 10) * 10 + index + 1
          return <button key={page} type="button" aria-current={page === orderPage ? 'page' : undefined}
            onClick={() => { setOrderPage(page); setPageJump(String(page)); setSelectedOrder(null) }}>{page}</button>
        })}
        <button type="button" disabled={orderPage >= totalPages} onClick={() => {
          setOrderPage(value => value + 1); setPageJump(String(orderPage + 1)); setSelectedOrder(null)
        }}>下一页</button>
        <label>跳转 <input type="number" min={1} max={totalPages || 1} value={pageJump} onChange={(event) => { setPageJump(event.target.value) }} /></label>
        <button type="button" onClick={() => {
          const page = Number(pageJump)
          if (Number.isInteger(page) && page >= 1 && page <= totalPages) { setOrderPage(page); setSelectedOrder(null) }
        }}>前往</button>
      </div></>}</section>
    {mode === 'manufacturing' && selectedOrder !== null && (detailError
      ? <section className={css.card} role="alert">{detailError}
        <button type="button" onClick={() => { setDetailReload(value => value + 1) }}>重试</button></section>
      : detail?.order.code !== selectedOrder ? <section className={css.card}>正在查询订单 {selectedOrder} 的工单与工序…</section>
        : <ManufacturingOrderDetail detail={detail} />)}
    {mode === 'manufacturing' && <div className={css.columns}>
      <section className={css.card}><h2>规则库 · {data.counts.rules} 条</h2>
        {data.rules.slice(0, 8).map(rule => <div key={rule.code} className={css.plantHeading}>
          <strong>{rule.code}</strong><span>{rule.description} · 触发 {rule.trigger_count} 次</span></div>)}
      </section><section className={css.card}><h2>工艺知识 · {data.counts.knowledge} 条</h2>
        {data.knowledge.slice(0, 8).map(item => <div key={item.code} className={css.plantHeading}>
          <strong>{item.code}</strong><span>{item.title} · {item.detail_level === 'catalog' ? '目录级' : '完整详情'}</span></div>)}
      </section></div>}
    <footer className={css.footer}>演示数据集 {data.dataset_code} v{data.dataset_version} · 数据时间 {businessTime(data.as_of_at)}</footer>
  </div>
}
