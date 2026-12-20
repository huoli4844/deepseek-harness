/** 管理弹窗的数据加载和图谱交互，不负责布局计算或绘图。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useLocaleId, useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { Category, EnterpriseGraph, FlowSubgraph } from './model.ts'
import { loadEnterpriseGraph } from './source.ts'
import { ontologyTextTranslator } from '../ontology-flow/ontology-i18n.ts'
import { activateFlowNodes, categoriesFor, defaultSeed, graphSpec, simulateActivation } from './viewmodel.ts'
import { matchEnterpriseNodeHits } from './turn-hits.ts'
import type { MentionMessage } from '../ontology-flow/mentions.ts'
import { GraphContent } from './components/GraphContent.tsx'
import css from './ontology-dialog.module.css'

type Mode = 'browse' | 'simulation'

function Graph({ graph, mode, activeNodes, activeNames, flowGraph, messages }: {
  readonly graph: EnterpriseGraph
  readonly mode: Mode
  readonly activeNodes?: ReadonlySet<number> | undefined
  readonly activeNames?: readonly string[] | undefined
  readonly flowGraph?: FlowSubgraph | undefined
  readonly messages?: readonly MentionMessage[] | undefined
}) {
  const t = useLocaleText()
  const localeId = useLocaleId()
  const categories = categoriesFor(t)
  const [seed, setSeed] = useState(() => mode === 'simulation' ? defaultSeed(graph) : undefined)
  const [selected, setSelected] = useState<number>()
  const [query, setQuery] = useState('')
  const [visible, setVisible] = useState<ReadonlySet<Category>>(() => new Set(categories.map(category => category.key)))
  const [showLabels, setShowLabels] = useState(false)
  const [autoRotate, setAutoRotate] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [resetKey, setResetKey] = useState(0)
  const flowActive = useMemo(
    () => activateFlowNodes(graph, activeNames ?? [], flowGraph),
    [graph, activeNames, flowGraph],
  )
  const displayGraph = flowActive.graph
  const baseActive = useMemo(
    () => activeNodes ?? (seed === undefined ? new Set<number>() : simulateActivation(graph, seed)),
    [graph, seed, activeNodes],
  )
  const conversationHits = useMemo(() => matchEnterpriseNodeHits(graph, messages ?? []), [graph, messages])
  const active = useMemo(() => {
    const merged = new Set(conversationHits.length > 0 ? conversationHits : baseActive)
    for (const id of flowActive.ids) merged.add(id)
    return merged
  }, [conversationHits, baseActive, flowActive])
  const spec = useMemo(() => graphSpec(displayGraph, active, visible, query, showLabels, zoom, autoRotate, t),
    [displayGraph, active, visible, query, showLabels, zoom, autoRotate, t, localeId])
  const select = useCallback((index: number) => { setSelected(spec.nodes[index]?.id) }, [spec])
  const hitLabels = conversationHits
    .map(id => graph.nodes[id]?.label)
    .filter((label): label is string => label !== undefined)
  const baseLabels = Array.from(baseActive, id => graph.nodes[id]?.label)
    .filter((label): label is string => label !== undefined)
  const labelNames = Array.from(new Set([
    ...(hitLabels.length > 0 ? hitLabels : baseLabels),
    ...flowActive.labels,
  ]))
  const activeLabels = labelNames.join(t('ontology.listSeparator'))
  const activeTitle = hitLabels.length > 0 || flowActive.labels.length > 0
    ? t('ontology.dialog.hitTitle')
    : t('ontology.dialog.simulatedTitle')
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
  const toggleRotate = useCallback(() => { setAutoRotate(value => !value) }, [])
  const zoomBy = useCallback((direction: -1 | 1) => {
    setZoom(value => Math.max(0.5, Math.min(5, value * 1.25 ** direction)))
  }, [])
  const reset = useCallback(() => { setZoom(1); setResetKey(value => value + 1) }, [])
  const simulate = useCallback(() => { if (current) setSeed(current.id) }, [current])
  return <GraphContent title={graph.title} spec={spec} query={query} activeLabels={activeLabels} activeTitle={activeTitle}
    categories={categories.map(item => ({ ...item, checked: visible.has(item.key) }))} resetKey={resetKey}
    selected={current?.label} onQuery={setQuery} onSelect={select} onCategory={toggleCategory}
    autoRotate={autoRotate} onRotate={toggleRotate}
    onLabels={toggleLabels} onZoom={zoomBy} onReset={reset} onSimulate={mode === 'simulation' && !activeNodes ? simulate : undefined} />
}

/** 打开后按需加载文件的图谱投影，关闭时释放此次查看状态。 */
export function OntologyDialog({ onClose, mode = 'simulation', activeNodes, activeNames, flowGraph, messages }: {
  readonly onClose: () => void
  readonly mode?: Mode
  readonly activeNodes?: ReadonlySet<number> | undefined
  readonly activeNames?: readonly string[] | undefined
  readonly flowGraph?: FlowSubgraph | undefined
  readonly messages?: readonly MentionMessage[] | undefined
}) {
  const t = useLocaleText()
  const localeId = useLocaleId()
  const [state, setState] = useState<
    { readonly kind: 'loading' | 'error' } | { readonly kind: 'ready'; readonly graph: EnterpriseGraph }
  >({ kind: 'loading' })
  useEffect(() => {
    let mounted = true
    void loadEnterpriseGraph(t, ontologyTextTranslator(localeId)).then((graph) => {
      if (mounted) setState({ kind: 'ready', graph })
    }, () => {
      if (mounted) setState({ kind: 'error' })
    })
    return () => { mounted = false }
  }, [localeId, t])
  return <Modal open maxWidth={1140}
    title={mode === 'browse' ? t('ontology.dialog.browseTitle') : t('ontology.dialog.liveTitle')}
    closeLabel={t('ontology.dialog.closeLabel')}
    onClose={onClose} className={css.dialog ?? ''} contentClassName={css.content ?? ''}>
    {state.kind === 'ready'
      ? <>
        <p className={css.version}>{state.graph.title}</p>
        <Graph graph={state.graph} mode={mode} activeNodes={activeNodes} activeNames={activeNames}
          flowGraph={flowGraph} messages={messages} />
      </>
      : <p className={css.version} role="status">
        {state.kind === 'loading' ? t('ontology.loading') : t('ontology.loadError')}
      </p>}
  </Modal>
}
