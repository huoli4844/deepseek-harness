/** 航宇原型数据容器：保留原 HTML，并从同源宿主代理向隔离页面注入数据库快照。 */
import { useEffect, useRef, useState } from 'react'
import type { CostPrototypeData } from './cost-prototype-source.ts'
import { loadCostPrototype } from './cost-prototype-source.ts'
import css from './hangyu-panel.module.css'
import type { ManufacturingOverview, ManufacturingScenario } from './manufacturing-model.ts'
import { loadManufacturingOrderDetail, loadManufacturingOrderPage, loadManufacturingOverview, loadManufacturingScenarios } from './manufacturing-source.ts'

type DataView = 'cost' | 'manufacturing'

/** 经营与制造页面共用的只读快照。 */
type Snapshot = { readonly view: 'cost'; readonly payload: CostPrototypeData }
  | { readonly view: 'manufacturing'
    readonly payload: ManufacturingOverview
    readonly scenarios: readonly ManufacturingScenario[] }

/** 加载数据库快照；不同页面保持独立的数据契约。 */
async function loadSnapshot(view: DataView, signal: AbortSignal): Promise<Snapshot> {
  if (view === 'cost') return { view, payload: await loadCostPrototype(signal) }
  const [payload, scenarios] = await Promise.all([
    loadManufacturingOverview(signal), loadManufacturingScenarios(signal),
  ])
  if (scenarios.some(item => item.dataset_version !== payload.dataset_version)) {
    throw new Error('制造概览与场景快照版本不一致，请重新同步数据。')
  }
  return { view, payload, scenarios }
}

/** 复用原页面布局、脚本和样式，并只把已经查询成功的数据送入该 iframe。 */
export function HangyuDataFrame({ view, path, title }: {
  readonly view: DataView
  readonly path: string
  readonly title: string
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setSnapshot(null)
    setError('')
    loadSnapshot(view, controller.signal).then(setSnapshot).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '航宇数据加载失败。')
    })
    return () => { controller.abort() }
  }, [view, reload])

  useEffect(() => {
    if (view !== 'manufacturing' || snapshot === null) return
    const onMessage = (event: MessageEvent<unknown>) => {
      const requester = frame.current?.contentWindow
      if (!requester || event.source !== requester || event.origin !== 'null'
        || typeof event.data !== 'object' || event.data === null || !('type' in event.data)) return
      if (event.data.type === 'hangyu-manufacturing-list-request') {
        if (!('page' in event.data) || !Number.isSafeInteger(event.data.page)
          || typeof event.data.page !== 'number' || event.data.page < 1 || event.data.page > 100000
          || !('keyword' in event.data) || typeof event.data.keyword !== 'string'
          || event.data.keyword.length > 120 || !('sortBy' in event.data)
          || typeof event.data.sortBy !== 'string'
          || !['code', 'product', 'quantity', 'due_date', 'work_order_count', 'operation_count', 'status']
            .includes(event.data.sortBy) || !('sortDir' in event.data)
          || (event.data.sortDir !== 'asc' && event.data.sortDir !== 'desc')) return
        const page = event.data.page
        const keyword = event.data.keyword
        const sortBy = event.data.sortBy
        const sortDir = event.data.sortDir
        void loadManufacturingOrderPage({ page, pageSize: 10, keyword, status: '', sortBy, sortDir })
          .then((payload) => {
            if (frame.current?.contentWindow === requester) {
              requester.postMessage({ type: 'hangyu-manufacturing-list-result', page, keyword, sortBy, sortDir, payload }, '*')
            }
          }).catch((cause: unknown) => {
            const error = cause instanceof Error ? cause.message : '订单列表加载失败。'
            if (frame.current?.contentWindow === requester) {
              requester.postMessage({ type: 'hangyu-manufacturing-list-result', page, keyword, sortBy, sortDir, error }, '*')
            }
          })
        return
      }
      if (event.data.type !== 'hangyu-manufacturing-order-request'
        || !('code' in event.data) || typeof event.data.code !== 'string') return
      const code = event.data.code
      if (!/^[A-Za-z0-9_-]{1,120}$/u.test(code)) return
      void loadManufacturingOrderDetail(code).then((payload) => {
        if (frame.current?.contentWindow === requester) {
          requester.postMessage({ type: 'hangyu-manufacturing-order-result', code, payload }, '*')
        }
      }).catch((cause: unknown) => {
        const error = cause instanceof Error ? cause.message : '订单详情加载失败。'
        if (frame.current?.contentWindow === requester) {
          requester.postMessage({ type: 'hangyu-manufacturing-order-result', code, error }, '*')
        }
      })
    }
    window.addEventListener('message', onMessage)
    return () => { window.removeEventListener('message', onMessage) }
  }, [view, snapshot])

  if (error) return <div className={css.dataState} role="alert">{error}
    <button type="button" onClick={() => { setReload(value => value + 1) }}>重试</button></div>
  if (snapshot === null) return <div className={css.dataState}>正在查询航宇数据…</div>
  return <iframe ref={frame} className={css.frame} src={path} title={title} sandbox="allow-scripts"
    onLoad={() => {
      frame.current?.contentWindow?.postMessage({
        type: snapshot.view === 'cost' ? 'hangyu-cost-snapshot' : 'hangyu-manufacturing-snapshot',
        payload: snapshot.payload,
        scenarios: snapshot.view === 'manufacturing' ? snapshot.scenarios : undefined,
      }, '*')
    }} />
}
