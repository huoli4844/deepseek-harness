/** 业务流程图谱容器：负责只读加载与交互，不定义业务节点和关系。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChartView } from '../charts/ChartView.tsx'
import { FLOW_CARD_HALF_HEIGHT, FLOW_CARD_HALF_WIDTH, FLOW_MAP_PADDING } from '../charts/flow-map-layout.ts'
import type { ChartSpec } from '../charts/model.ts'
import type { FlowCatalog, FlowSummary } from './model.ts'
import { getFlow, getFlowCounts, listFlows } from './source.ts'
import { layoutFlow, selectFlowGroup, showAdjacentEdgeLabel } from './viewmodel.ts'
import css from './business-flow.module.css'

const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5] as const

/** 展示当前账号有权读取的流程图谱。 */
export function BusinessFlowScreen({ flowKey }: { readonly flowKey?: string } = {}) {
  const [flows, setFlows] = useState<readonly FlowSummary[]>([])
  const [key, setKey] = useState('')
  const [catalog, setCatalog] = useState<FlowCatalog | null>(null)
  const [nodeTotals, setNodeTotals] = useState<Readonly<Record<string, number>>>({})
  const [groupKey, setGroupKey] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [detailOpen, setDetailOpen] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [full, setFull] = useState(false)
  const [layoutVersion, setLayoutVersion] = useState(0)
  const [exportRequest, setExportRequest] = useState(0)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const canvasRef = useRef<HTMLDivElement>(null)
  const activeKey = flowKey ?? key
  useEffect(() => {
    if (flowKey) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setCatalog(null)
    setNodeTotals({})
    setSelected('')
    setDetailOpen(false)
    void listFlows(controller.signal).then((items) => {
      setFlows(items)
      setKey(items[0]?.key ?? '')
      if (!items.length) { setCatalog(null); setLoading(false) }
    }).catch((cause: unknown) => { if (!controller.signal.aborted) { setError(String(cause)); setLoading(false) } })
    return () => { controller.abort() }
  }, [flowKey])
  useEffect(() => {
    if (!activeKey) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setCatalog(null)
    setNodeTotals({})
    setSelected('')
    setDetailOpen(false)
    void Promise.all([
      getFlow(activeKey, controller.signal),
      getFlowCounts(activeKey, controller.signal).catch(() => undefined),
    ]).then(([value, totals]) => {
      if (controller.signal.aborted) return
      const group = value.groups.find(item => item.key === 'main')?.key ?? value.groups[0]?.key ?? ''
      const scope = value.groups.find(item => item.key === group)
      setCatalog(value)
      setNodeTotals(totals ?? {})
      setGroupKey(group)
      setSelected(scope?.nodes[0] ?? value.nodes[0]?.key ?? '')
      setLoading(false)
    })
      .catch((cause: unknown) => { if (!controller.signal.aborted) { setError(String(cause)); setLoading(false) } })
    return () => { controller.abort() }
  }, [activeKey])
  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const measure = (): void => {
      const rect = canvas.getBoundingClientRect()
      const width = Math.round(rect.width), height = Math.round(rect.height)
      setViewport(current => current.width === width && current.height === height ? current : { width, height })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(canvas)
    return () => { observer.disconnect() }
  }, [loading, full, activeKey])
  const graph = useMemo(() => catalog ? layoutFlow(selectFlowGroup(catalog, groupKey)) : null, [catalog, groupKey])
  const shown = useMemo(() => graph?.nodes.filter(node => !query.trim()
    || `${node.label} ${node.caption ?? ''} ${node.description ?? ''}`.includes(query.trim())) ?? [], [graph, query])
  const visible = new Set(shown.map(node => node.key))
  const edges = graph?.edges.filter(edge => visible.has(edge.source) && visible.has(edge.target)) ?? []
  const picked = detailOpen ? graph?.nodes.find(node => node.key === selected) : undefined
  const graphWidth = shown.length ? Math.max(1, Math.ceil(Math.max(...shown.map(node => node.x))
    + FLOW_CARD_HALF_WIDTH + FLOW_MAP_PADDING)) : 0
  const graphHeight = shown.length ? Math.max(1, Math.ceil(Math.max(...shown.map(node => node.y))
    + FLOW_CARD_HALF_HEIGHT + FLOW_MAP_PADDING)) : 0
  const fitScale = viewport.width > 0 && graphWidth > 0 && graphHeight > 0
    ? Math.max(0.5, Math.min(1, viewport.width / graphWidth, viewport.height > 0 ? viewport.height / graphHeight : 1))
    : 0.75
  const scale = fitScale * zoom
  const offsetX = Math.max(0, (viewport.width - graphWidth * scale) / 2)
  const offsetY = Math.max(0, (viewport.height - graphHeight * scale) / 2)
  const chooseNode = useCallback((index: number) => {
    setSelected(shown[index]?.key ?? '')
    setDetailOpen(true)
  }, [shown])
  const changeZoom = useCallback((direction: -1 | 1) => {
    setZoom((current) => {
      const index = ZOOM_LEVELS.findIndex(level => level === current)
      return ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, index + direction))] ?? current
    })
  }, [])
  const spec: ChartSpec | null = catalog && shown.length ? {
    kind: 'business-flow', title: catalog.title, zoom: 1, render: 'svg',
    nodes: shown.map((node) => {
      const total = nodeTotals[node.key]
      const caption = total === undefined ? node.caption : `• 共 ${total} 条`
      return {
        key: node.key, label: node.label,
        ...(caption === undefined ? {} : { caption }),
        ...(node.icon === undefined ? {} : { icon: node.icon }),
        x: node.x, y: node.y, selected: node.key === selected,
      }
    }),
    edges: edges.map(edge => ({
      key: edge.key, source: edge.source, target: edge.target,
      ...(edge.label === undefined ? {} : { label: edge.label }),
      ...(edge.condition === undefined ? {} : { condition: edge.condition }),
      showLabel: edge.label !== undefined && (shown.length <= 15 || showAdjacentEdgeLabel(edge, shown)),
      highlight: selected !== '' && (edge.source === selected || edge.target === selected),
    })),
  } : null
  return <section className={`${css.root} ${full ? css.full : ''}`}>
    <div className={css.toolbar}>
      <div className={css.heading}><span className={css.mark} aria-hidden="true">◇</span><strong>业务流程图谱</strong></div>
      <div className={css.filters}>
        {!flowKey && <select aria-label="选择业务流程" value={key} onChange={(event) => {
          setKey(event.target.value); setQuery(''); setZoom(1); setDetailOpen(false)
        }}>
          {flows.map(flow => <option key={flow.key} value={flow.key}>{flow.title}</option>)}
        </select>}
        {catalog && catalog.groups.length > 1 && <select aria-label="选择流程分组" value={groupKey}
          onChange={(event) => {
            const next = catalog.groups.find(group => group.key === event.target.value)
            setGroupKey(event.target.value); setSelected(next?.nodes[0] ?? ''); setQuery(''); setZoom(1)
            setDetailOpen(false); setLayoutVersion(value => value + 1)
          }}>
          {catalog.groups.map(group => <option key={group.key} value={group.key}>{group.label || group.key}</option>)}
          <option value="">全部关系</option>
        </select>}
        <input aria-label="搜索图谱节点" placeholder="搜索并定位节点" value={query}
          onChange={(event) => { setQuery(event.target.value); setSelected(''); setDetailOpen(false); setLayoutVersion(value => value + 1) }} />
      </div>
      <div className={css.actions}>
        <span className={css.count}><b>{shown.length}</b> 个节点 <i aria-hidden="true" /> <b>{edges.length}</b> 条关系</span>
        <button type="button" onClick={() => { setZoom(1); setQuery(''); setDetailOpen(false); setLayoutVersion(value => value + 1) }}>自动排列</button>
        <select aria-label="显示大小" value={zoom} onChange={(event) => { setZoom(Number(event.target.value)) }}>
          <option value={0.5}>50%</option><option value={0.75}>75%</option><option value={1}>100%</option>
          <option value={1.25}>125%</option><option value={1.5}>150%</option>
        </select>
        <button type="button" onClick={() => { setFull(!full) }}>{full ? '退出全屏' : '全屏'}</button>
        <button type="button" onClick={() => { setExportRequest(value => value + 1) }}>导出图片</button>
      </div>
    </div>
    {error ? <p className={css.message} role="alert">{error}</p> : loading ? <p className={css.message}>正在加载图谱…</p>
      : !activeKey ? <p className={css.message}>当前账号没有可见的业务流程</p>
        : !spec ? <p className={css.message}>当前流程没有可展示的节点</p>
          : <div ref={canvasRef} className={css.canvas}>
            <div className={css.viewport} style={{ width: graphWidth, height: graphHeight,
              transform: `translate(${offsetX}px, ${offsetY}px) scale(${scale})` }}>
              <div key={`${activeKey}:${layoutVersion}`} className={css.graph} style={{ width: graphWidth, height: graphHeight }}>
                <ChartView spec={spec} onDataClick={chooseNode} onZoomStep={changeZoom} exportRequest={exportRequest} />
              </div>
            </div>
            {picked && <aside className={css.detail}>
              <button type="button" aria-label="关闭节点详情" onClick={() => { setDetailOpen(false) }}>×</button>
              <strong>{picked.label}</strong><p>{picked.description || picked.caption || '暂无节点说明'}</p>
              {picked.tables?.length ? <small>关联业务表：{picked.tables.join('、')}</small> : null}
            </aside>}
            <div className={css.foot}>按住空白处拖动整张图 · 拖动卡片调整节点位置 · 滚轮缩放</div>
          </div>}
  </section>
}
