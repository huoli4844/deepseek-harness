/** 业务流程图谱容器：负责只读加载与交互，不定义业务节点和关系。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChartView } from '../../charts/ChartView.tsx'
import type { ChartSpec } from '../../charts/model.ts'
import type { FlowCatalog, FlowSummary } from './model.ts'
import { getFlow, listFlows } from './source.ts'
import { layoutFlow, selectFlowGroup, showAdjacentEdgeLabel } from './viewmodel.ts'
import css from './business-flow.module.css'

const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5] as const

/** 展示当前账号有权读取的流程图谱。 */
export function BusinessFlowScreen({ flowKey }: { readonly flowKey?: string } = {}) {
  const [flows, setFlows] = useState<readonly FlowSummary[]>([])
  const [key, setKey] = useState('')
  const [catalog, setCatalog] = useState<FlowCatalog | null>(null)
  const [groupKey, setGroupKey] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [zoom, setZoom] = useState(1)
  const [full, setFull] = useState(false)
  const [layoutVersion, setLayoutVersion] = useState(0)
  const [exportRequest, setExportRequest] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void listFlows(controller.signal).then((items) => {
      setFlows(items)
      const requested = flowKey ? items.find(item => item.key === flowKey) : items[0]
      setKey(requested?.key ?? '')
      if (!requested) {
        setLoading(false)
        if (flowKey) setError('当前业务链路暂无可访问的已发布图谱')
      }
    }).catch((cause: unknown) => { if (!controller.signal.aborted) { setError(String(cause)); setLoading(false) } })
    return () => { controller.abort() }
  }, [flowKey])
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setCatalog(null)
    setSelected('')
    void getFlow(key, controller.signal).then((value) => {
      setCatalog(value)
      setGroupKey(value.groups.find(group => group.key === 'main')?.key ?? value.groups[0]?.key ?? '')
      setLoading(false)
    })
      .catch((cause: unknown) => { if (!controller.signal.aborted) { setError(String(cause)); setLoading(false) } })
    return () => { controller.abort() }
  }, [key])
  const graph = useMemo(() => catalog ? layoutFlow(selectFlowGroup(catalog, groupKey)) : null, [catalog, groupKey])
  const shown = useMemo(() => graph?.nodes.filter(node => !query.trim()
    || `${node.label} ${node.caption ?? ''} ${node.description ?? ''}`.includes(query.trim())) ?? [], [graph, query])
  const visible = new Set(shown.map(node => node.key))
  const edges = graph?.edges.filter(edge => visible.has(edge.source) && visible.has(edge.target)) ?? []
  const picked = graph?.nodes.find(node => node.key === selected)
  const chooseNode = useCallback((index: number) => { setSelected(shown[index]?.key ?? '') }, [shown])
  const changeZoom = useCallback((direction: -1 | 1) => {
    setZoom((current) => {
      const index = ZOOM_LEVELS.findIndex(level => level === current)
      return ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, index + direction))] ?? current
    })
  }, [])
  const spec: ChartSpec | null = catalog && shown.length ? {
    kind: 'business-flow', title: catalog.title, zoom, nodes: shown.map(node => ({ key: node.key,
      label: node.label, caption: node.caption, icon: node.icon, x: node.x, y: node.y, selected: node.key === selected })),
    edges: edges.map(edge => ({ key: edge.key, source: edge.source, target: edge.target,
      label: edge.label, condition: edge.condition,
      showLabel: shown.length <= 15 && showAdjacentEdgeLabel(edge, shown) })),
  } : null
  return <section className={`${css.root} ${full ? css.full : ''}`}>
    <div className={css.toolbar}>
      <div className={css.heading}><span className={css.mark} aria-hidden="true">◇</span><strong>业务流程图谱</strong></div>
      <div className={css.filters}>
        {!flowKey && <select aria-label="选择业务流程" value={key} onChange={(event) => { setKey(event.target.value); setQuery(''); setZoom(1) }}>
          {flows.map(flow => <option key={flow.key} value={flow.key}>{flow.title}</option>)}
        </select>}
        {catalog && catalog.groups.length > 1 && <select aria-label="选择流程分组" value={groupKey}
          onChange={(event) => { setGroupKey(event.target.value); setSelected(''); setQuery(''); setZoom(1); setLayoutVersion(value => value + 1) }}>
          {catalog.groups.map(group => <option key={group.key} value={group.key}>{group.label || group.key}</option>)}
          <option value="">全部关系</option>
        </select>}
        <input aria-label="搜索图谱节点" placeholder="搜索并定位节点" value={query}
          onChange={(event) => { setQuery(event.target.value); setSelected(''); setLayoutVersion(value => value + 1) }} />
      </div>
      <div className={css.actions}>
        <span className={css.count}><b>{shown.length}</b> 个节点 <i aria-hidden="true" /> <b>{edges.length}</b> 条关系</span>
        <button type="button" onClick={() => { setZoom(1); setQuery(''); setLayoutVersion(value => value + 1) }}>自动排列</button>
        <select aria-label="显示大小" value={zoom} onChange={(event) => { setZoom(Number(event.target.value)) }}>
          <option value={0.5}>50%</option><option value={0.75}>75%</option><option value={1}>100%</option>
          <option value={1.25}>125%</option><option value={1.5}>150%</option>
        </select>
        <button type="button" onClick={() => { setFull(!full) }}>{full ? '退出全屏' : '全屏'}</button>
        <button type="button" onClick={() => { setExportRequest(value => value + 1) }}>导出图片</button>
      </div>
    </div>
    {error ? <p className={css.message} role="alert">{error}</p> : loading ? <p className={css.message}>正在加载图谱…</p>
      : !flows.length ? <p className={css.message}>当前账号没有可见的业务流程</p>
        : !spec ? <p className={css.message}>当前流程没有可展示的节点</p>
          : <div className={css.canvas}>
            <div key={`${key}:${layoutVersion}`} className={css.graph} style={{ width: Math.max(900, ...shown.map(node => node.x + 300)),
              height: Math.max(570, ...shown.map(node => node.y + 180)) }}>
              <ChartView spec={spec} onDataClick={chooseNode} onZoomStep={changeZoom} exportRequest={exportRequest} />
            </div>
            {picked && <aside className={css.detail}>
              <button type="button" aria-label="关闭节点详情" onClick={() => { setSelected('') }}>×</button>
              <strong>{picked.label}</strong><p>{picked.description || picked.caption || '暂无节点说明'}</p>
              {picked.tables?.length ? <small>关联业务表：{picked.tables.join('、')}</small> : null}
            </aside>}
            <div className={css.foot}>按住空白处拖动整张图 · 拖动卡片调整节点位置 · 滚轮缩放</div>
          </div>}
  </section>
}
