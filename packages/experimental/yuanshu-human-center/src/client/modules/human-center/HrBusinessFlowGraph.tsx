/** 人力业务图谱弹层：只读加载人力业务流程目录并以图谱方式展示节点与业务关系。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { ChartView } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { fetchHrBusinessFlow } from './hr-business-flow-source.ts'
import type { HrBusinessFlow } from './hr-business-flow-source.ts'
import { hrFlowGraph, hrFlowGroupKey } from './hr-business-flow-viewmodel.ts'
import css from './human-center.module.css'

const ZOOM_LEVELS = [0.6, 0.75, 1, 1.25, 1.5] as const

/** 展示人力业务 flowchart；关闭时由父级卸载并取消未完成请求。 */
export function HrBusinessFlowGraph({ onClose }: { readonly onClose: () => void }) {
  const [data, setData] = useState<HrBusinessFlow>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [groupKey, setGroupKey] = useState('')
  const [query, setQuery] = useState('')
  const [zoom, setZoom] = useState(1)
  const [selectedKey, setSelectedKey] = useState('')
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const offsetRef = useRef(offset)
  offsetRef.current = offset
  const panelRef = useRef<HTMLDivElement>(null)
  const stopDragRef = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => { stopDragRef.current?.() }, [])
  useEffect(() => {
    const controller = new AbortController()
    setData(undefined)
    setError('')
    void fetchHrBusinessFlow(controller.signal).then((value) => {
      if (controller.signal.aborted) return
      const groupKey = hrFlowGroupKey(value.catalog, 'main')
      const first = value.catalog.groups.find(group => group.key === groupKey)?.nodes[0]
        ?? value.catalog.nodes[0]?.key ?? ''
      setData(value)
      setGroupKey(groupKey)
      setSelectedKey(first)
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '人力业务图谱读取失败')
    })
    return () => { controller.abort() }
  }, [attempt])
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey) }
  }, [onClose])
  const graph = useMemo(() => data === undefined ? undefined
    : hrFlowGraph(data.catalog, data.nodeTotals, groupKey, query, zoom, selectedKey), [data, groupKey, query, zoom, selectedKey])
  const changeZoom = useCallback((direction: -1 | 1) => {
    setZoom((current) => {
      const index = ZOOM_LEVELS.findIndex(level => level === current)
      return ZOOM_LEVELS[Math.max(0, Math.min(ZOOM_LEVELS.length - 1, index + direction))] ?? current
    })
  }, [])
  const retry = useCallback(() => { setAttempt(value => value + 1) }, [])
  const selectNode = useCallback((index: number) => {
    const node = graph?.nodes[index]
    setSelectedKey(current => node?.key === current ? '' : node?.key ?? '')
  }, [graph])
  const startDrag = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button'))) return
    const panel = panelRef.current
    if (!panel) return
    event.preventDefault()
    stopDragRef.current?.()
    const startX = event.clientX, startY = event.clientY
    const origin = offsetRef.current
    const rect = panel.getBoundingClientRect()
    const baseLeft = rect.left - origin.x, baseTop = rect.top - origin.y
    const minX = 8 - baseLeft, maxX = window.innerWidth - 8 - baseLeft - rect.width
    const minY = 8 - baseTop, maxY = window.innerHeight - 8 - baseTop - rect.height
    const clamp = (value: number, min: number, max: number): number => max < min ? value : Math.min(max, Math.max(min, value))
    const move = (next: PointerEvent): void => {
      setOffset({
        x: clamp(origin.x + next.clientX - startX, minX, maxX),
        y: clamp(origin.y + next.clientY - startY, minY, maxY),
      })
    }
    const stop = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      stopDragRef.current = undefined
    }
    stopDragRef.current = stop
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop, { once: true })
    window.addEventListener('pointercancel', stop, { once: true })
  }
  const selected = graph?.nodes.find(node => node.key === selectedKey)
  return <div className={css.flowOverlay} role="dialog" aria-modal="true" aria-label="人力业务图谱"
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div ref={panelRef} className={css.flowPanel} style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}>
      <header className={css.flowHeader} onPointerDown={startDrag}>
        <div className={css.flowTitle}>
          <span className={css.flowMark} aria-hidden="true">◇</span>
          <div><strong>{data?.catalog.title ?? '人力业务图谱'}</strong>
            {data?.catalog.subtitle !== undefined && <small>{data.catalog.subtitle}</small>}</div>
        </div>
        <Button size="sm" variant="outline" onClick={onClose}>关闭</Button>
      </header>
      {data !== undefined && <div className={css.flowToolbar}>
        {data.catalog.groups.length > 1 && <select aria-label="选择流程分组" value={groupKey}
          onChange={(event) => { setGroupKey(event.target.value); setSelectedKey('') }}>
          {data.catalog.groups.map(group => <option key={group.key} value={group.key}>{group.label ?? group.key}</option>)}
        </select>}
        <input aria-label="搜索图谱节点" placeholder="搜索节点" value={query}
          onChange={(event) => { setQuery(event.target.value); setSelectedKey('') }} />
        <span className={css.flowCount}>{graph?.nodes.length ?? 0} 个节点 · {graph?.edges.length ?? 0} 条关系</span>
        <select aria-label="图谱缩放" value={zoom} onChange={(event) => { setZoom(Number(event.target.value)) }}>
          {ZOOM_LEVELS.map(level => <option key={level} value={level}>{Math.round(level * 100)}%</option>)}
        </select>
      </div>}
      {error !== '' && <div className={css.flowMessage} role="alert"><p>{error}</p>
        <Button size="sm" variant="outline" onClick={retry}>重试</Button></div>}
      {error === '' && data === undefined && <p className={css.flowMessage} role="status">正在加载人力业务图谱…</p>}
      {error === '' && data !== undefined && graph?.spec === undefined && <p className={css.flowMessage} role="status">当前分组没有匹配的节点。</p>}
      {graph?.spec !== undefined && <div className={css.flowCanvas}>
        <div key={`${groupKey}:${query}`} className={css.flowGraph} style={{ width: Math.max(1000, ...graph.nodes.map(node => node.x + 320)),
          height: Math.max(560, ...graph.nodes.map(node => node.y + 200)) }}>
          <ChartView spec={graph.spec} onDataClick={selectNode} onZoomStep={changeZoom} />
        </div>
        {selected !== undefined && <aside className={css.flowDetail}>
          <strong>{selected.label}</strong>
          <p>{selected.description || selected.caption || '暂无节点说明'}</p>
          {selected.tables !== undefined && selected.tables.length > 0 && <small>关联业务表：{selected.tables.join('、')}</small>}
        </aside>}
        <span className={css.flowHint}>按住空白处拖动图谱 · 滚轮缩放</span>
      </div>}
    </div>
  </div>
}
