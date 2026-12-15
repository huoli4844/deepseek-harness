/** 管理弹窗的数据加载和图谱交互，不负责布局计算或绘图。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Category, EnterpriseGraph } from './model.ts'
import { loadEnterpriseGraph } from './source.ts'
import { categories, defaultSeed, graphSpec, simulateActivation } from './viewmodel.ts'
import { GraphContent } from './components/GraphContent.tsx'
import css from './ontology-dialog.module.css'

type Mode = 'browse' | 'simulation'

function Graph({ graph, mode, activeNodes }: {
  readonly graph: EnterpriseGraph
  readonly mode: Mode
  readonly activeNodes?: ReadonlySet<number> | undefined
}) {
  const [seed, setSeed] = useState(() => mode === 'simulation' ? defaultSeed(graph) : undefined)
  const [selected, setSelected] = useState<number>()
  const [query, setQuery] = useState('')
  const [visible, setVisible] = useState<ReadonlySet<Category>>(() => new Set(categories.map(category => category.key)))
  const [showLabels, setShowLabels] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [resetKey, setResetKey] = useState(0)
  const active = useMemo(() => activeNodes ?? (seed === undefined ? new Set<number>() : simulateActivation(graph, seed)),
    [graph, seed, activeNodes])
  const spec = useMemo(() => graphSpec(graph, active, visible, query, showLabels, zoom),
    [graph, active, visible, query, showLabels, zoom])
  const select = useCallback((index: number) => { setSelected(spec.nodes[index]?.id) }, [spec])
  const activeLabels = Array.from(active, id => graph.nodes[id]?.label).join('、')
  const current = spec.nodes.find(node => node.id === selected)
  const toggleCategory = useCallback((category: Category) => {
    setVisible((previous) => {
      const next = new Set(previous)
      if (next.has(category)) next.delete(category)
      else next.add(category)
      return next
    })
  }, [])
  const toggleLabels = useCallback(() => { setShowLabels(value => !value) }, [])
  const zoomBy = useCallback((direction: -1 | 1) => {
    setZoom(value => Math.max(0.5, Math.min(5, value * 1.25 ** direction)))
  }, [])
  const reset = useCallback(() => { setZoom(1); setResetKey(value => value + 1) }, [])
  const simulate = useCallback(() => { if (current) setSeed(current.id) }, [current])
  return <GraphContent title={graph.title} spec={spec} query={query} activeLabels={activeLabels}
    categories={categories.map(item => ({ ...item, checked: visible.has(item.key) }))} resetKey={resetKey}
    selected={current?.label} onQuery={setQuery} onSelect={select} onCategory={toggleCategory}
    onLabels={toggleLabels} onZoom={zoomBy} onReset={reset} onSimulate={mode === 'simulation' && !activeNodes ? simulate : undefined} />
}

/** 打开后按需加载文件的图谱投影，关闭时释放此次查看状态。 */
export function OntologyDialog({ onClose, mode = 'simulation', activeNodes }: {
  readonly onClose: () => void
  readonly mode?: Mode
  readonly activeNodes?: ReadonlySet<number> | undefined
}) {
  const [state, setState] = useState<
    { readonly kind: 'loading' | 'error' } | { readonly kind: 'ready'; readonly graph: EnterpriseGraph }
  >({ kind: 'loading' })
  useEffect(() => {
    let mounted = true
    void loadEnterpriseGraph().then((graph) => {
      if (mounted) setState({ kind: 'ready', graph })
    }, () => {
      if (mounted) setState({ kind: 'error' })
    })
    return () => { mounted = false }
  }, [])
  return <Modal open maxWidth={1140} title={mode === 'browse' ? '企业本体图谱' : '实时本体 · 企业图谱'} closeLabel="关闭企业本体图谱"
    onClose={onClose} className={css.dialog ?? ''} contentClassName={css.content ?? ''}>
    {state.kind === 'ready'
      ? <><p className={css.version}>{state.graph.title}</p><Graph graph={state.graph} mode={mode} activeNodes={activeNodes} /></>
      : <p className={css.version} role="status">{state.kind === 'loading' ? '正在加载企业本体…' : '企业本体加载失败'}</p>}
  </Modal>
}
