/** 本体决策流程对话视图：加载插件内置本体流程并以业务流程图谱展示；只读，不写入业务数据。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChartView } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import { useLocaleId, useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ConversationSnapshot, ConversationViewRequest } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { OntologyFlow } from './model.ts'
import { loadOntologyFlows, ontologyFlowErrorMessage } from './source.ts'
import { ontologyTextTranslator } from './ontology-i18n.ts'
import { ONTOLOGY_FLOW_VIEW_ID, ONTOLOGY_NODE_FOCUS_KIND, type OntologyNodeFocus } from './focus.ts'
import { resolveOntologyFocus } from './mentions.ts'
import { useChatTurnMessages } from './use-chat-turn-messages.ts'
import { matchFlowNodeHits } from '../ontology/turn-hits.ts'
import { EvidenceChainButton } from '../evidence-chain/EvidenceChainButton.tsx'
import type { TrajectorySelector } from '../evidence-chain/model.ts'
import { filterOntologyFlow, fitOntologyScale, ontologyFlowSpec, ontologyGraphSize } from './viewmodel.ts'
import css from './ontology-flow.module.css'

const ZOOM_LEVELS = [0.4, 0.5, 0.6, 0.75, 1, 1.25, 1.5] as const
const MIN_ZOOM = 0.4
const MAX_ZOOM = 1.5

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly flows: readonly OntologyFlow[] }
  | { readonly kind: 'error'; readonly cause: unknown }

function preferredFlow(flows: readonly OntologyFlow[]): OntologyFlow | undefined {
  return flows.find(flow => flow.title.includes('采购业务链路') || /procurement/i.test(flow.title)) ?? flows[0]
}

function focusOf(flow: OntologyFlow): string {
  return flow.nodes.some(node => node.id === flow.focusKey) ? flow.focusKey ?? '' : flow.nodes[0]?.id ?? ''
}

function focusTarget(request: ConversationViewRequest | null | undefined): OntologyNodeFocus | null {
  if (request === null || request === undefined || request.view !== ONTOLOGY_FLOW_VIEW_ID) return null
  return request.focus.kind === ONTOLOGY_NODE_FOCUS_KIND ? request.focus : null
}

/** 对话视图传入的一次性聚焦请求、确认回调与当前会话 Hook。 */
export interface OntologyFlowViewProps {
  readonly useConversation?: SnapshotSelectorHook<ConversationSnapshot> | undefined
  readonly useTrajectory?: TrajectorySelector | undefined
  readonly viewRequest?: ConversationViewRequest | null | undefined
  readonly completeViewRequest?: (() => void) | undefined
}

function ExpandIcon() {
  return <svg className={css.actionIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" />
    <path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" />
  </svg>
}

function DownloadIcon() {
  return <svg className={css.actionIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="m7 10 5 5 5-5" /><path d="M12 15V3" />
  </svg>
}

function EntryIcon() {
  return <svg className={css.badgeIcon} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <rect x="3" y="3" width="18" height="18" rx="5" />
  </svg>
}

function PathIcon() {
  return <svg className={css.badgeIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 12h16" /><path d="m14 6 6 6-6 6" />
  </svg>
}

/**
 * 展示一份或多份本体决策流程，支持切换流程、搜索、节点选择、缩放、全屏与导出。
 * @param props - 对话视图传入的聚焦请求与确认回调。
 * @returns 业务流程图谱视图。
 */
export function OntologyFlowView({
  useConversation, useTrajectory, viewRequest = null, completeViewRequest,
}: OntologyFlowViewProps = {}) {
  const t = useLocaleText()
  const localeId = useLocaleId()
  const turnMessages = useChatTurnMessages(useConversation)
  const [state, setState] = useState<LoadState>({ kind: 'loading' })
  const [title, setTitle] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [zoomScale, setZoomScale] = useState<number | null>(null)
  const [full, setFull] = useState(false)
  const [layoutRevision, setLayoutRevision] = useState(0)
  const [revision, setRevision] = useState(0)
  const [exportRequest, setExportRequest] = useState(0)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const canvasRef = useRef<HTMLDivElement>(null)
  const requestRef = useRef(viewRequest)
  requestRef.current = viewRequest
  const completeRef = useRef(completeViewRequest)
  completeRef.current = completeViewRequest
  const handledFocus = useRef<ConversationViewRequest | null>(null)
  const activeFocus = focusTarget(viewRequest)
  useEffect(() => {
    const controller = new AbortController()
    let mounted = true
    setState({ kind: 'loading' })
    void loadOntologyFlows(controller.signal, t, ontologyTextTranslator(localeId)).then((flows) => {
      if (!mounted) return
      const request = requestRef.current
      const pending = focusTarget(request)
      const resolved = pending === null ? null : resolveOntologyFocus(flows, pending)
      if (resolved !== null && request !== null) handledFocus.current = request
      const first = resolved?.flow ?? preferredFlow(flows)
      setTitle(first?.title ?? '')
      setQuery('')
      setSelected(resolved?.node.id ?? (first === undefined ? '' : focusOf(first)))
      setZoomScale(null)
      setLayoutRevision(value => value + 1)
      if (resolved !== null) completeRef.current?.()
      setState({ kind: 'ready', flows })
    }, (cause: unknown) => {
      if (!mounted || controller.signal.aborted) return
      setState({ kind: 'error', cause })
    })
    return () => { mounted = false; controller.abort() }
  }, [revision, t, localeId])
  useEffect(() => {
    if (state.kind !== 'ready' || viewRequest === null || activeFocus === null) return
    if (handledFocus.current === viewRequest) return
    handledFocus.current = viewRequest
    const resolved = resolveOntologyFocus(state.flows, activeFocus)
    if (resolved !== null) {
      setTitle(resolved.flow.title)
      setQuery('')
      setSelected(resolved.node.id)
      setZoomScale(null)
      setLayoutRevision(value => value + 1)
    }
    completeRef.current?.()
  }, [state, viewRequest, activeFocus])
  useEffect(() => {
    if (!full) return
    const close = (event: KeyboardEvent): void => { if (event.key === 'Escape') setFull(false) }
    window.addEventListener('keydown', close)
    return () => { window.removeEventListener('keydown', close) }
  }, [full])
  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return
    const measure = (): void => {
      const rect = canvas.getBoundingClientRect()
      const width = Math.round(rect.width), height = Math.round(rect.height)
      setViewport(current => current.width === width && current.height === height ? current : { width, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(canvas)
    return () => { observer.disconnect() }
  }, [state.kind])
  const flows = state.kind === 'ready' ? state.flows : []
  const flow = state.kind === 'ready' ? state.flows.find(item => item.title === title) ?? state.flows[0] : undefined
  const shownFlow = useMemo(() => flow === undefined ? undefined : filterOntologyFlow(flow, query), [flow, query])
  const flowHits = useMemo(() => matchFlowNodeHits(flows, turnMessages), [flows, turnMessages])
  const highlightedIds = useMemo(() => new Set(flowHits
    .filter(hit => hit.flowTitle === title)
    .map(hit => hit.nodeId)), [flowHits, title])
  const spec = useMemo(() => shownFlow === undefined ? null
    : ontologyFlowSpec(shownFlow, selected, highlightedIds), [shownFlow, selected, highlightedIds])
  const size = useMemo(() => shownFlow === undefined ? { width: 900, height: 570 } : ontologyGraphSize(shownFlow), [shownFlow])
  const fitScale = useMemo(() => fitOntologyScale(viewport.width, viewport.height, size.width, size.height), [viewport, size])
  const scale = zoomScale ?? fitScale
  const offsetX = (viewport.width - size.width * scale) / 2
  const offsetY = (viewport.height - size.height * scale) / 2
  const chooseFlow = useCallback((nextTitle: string) => {
    const next = flows.find(item => item.title === nextTitle)
    if (next === undefined) return
    setTitle(next.title)
    setQuery('')
    setSelected(focusOf(next))
    setZoomScale(null)
    setLayoutRevision(value => value + 1)
  }, [flows])
  const resetLayout = useCallback(() => {
    setQuery('')
    setSelected(flow === undefined ? '' : focusOf(flow))
    setZoomScale(null)
    setLayoutRevision(value => value + 1)
  }, [flow])
  const changeZoom = useCallback((direction: -1 | 1) => {
    setZoomScale((current) => {
      const base = current ?? fitScale
      const level = direction > 0
        ? ZOOM_LEVELS.find(value => value > base + 0.001)
        : [...ZOOM_LEVELS].reverse().find(value => value < base - 0.001)
      return level ?? current
    })
  }, [fitScale])
  const chooseNode = useCallback((index: number) => {
    const node = spec?.nodes[index]
    if (node !== undefined) setSelected(node.key)
  }, [spec])
  const graphKey = `${flow?.title ?? ''}:${query}:${layoutRevision}`
  const canZoomOut = scale > MIN_ZOOM + 0.001
  const canZoomIn = scale < MAX_ZOOM - 0.001
  return <section className={`${css.root} ${full ? css.full : ''}`} aria-label={t('ontologyFlow.ariaLabel')}>
    <div className={css.toolbar}>
      <div className={css.filters}>
        {flows.length > 0 && <select aria-label={t('ontologyFlow.selectFlow')} value={flow?.title ?? ''}
          onChange={(event) => { chooseFlow(event.currentTarget.value) }}>
          {flows.map(item => <option key={item.title} value={item.title}>{item.title}</option>)}
        </select>}
        <input aria-label={t('ontologyFlow.searchPlaceholder')} placeholder={t('ontologyFlow.searchPlaceholder')} value={query}
          onChange={(event) => { setQuery(event.currentTarget.value); setSelected('') }} />
      </div>
      <div className={css.actions}>
        <EvidenceChainButton flows={flows} useTrajectory={useTrajectory} />
        <span className={css.count}><EntryIcon /><b>{shownFlow?.nodes.length ?? 0}</b> {t('ontologyFlow.entriesUnit')}</span>
        <span className={css.count}><PathIcon /><b>{shownFlow?.edges.length ?? 0}</b> {t('ontologyFlow.pathsUnit')}</span>
        <button type="button" onClick={resetLayout}>{t('ontologyFlow.autoLayout')}</button>
        <select aria-label={t('ontologyFlow.displaySize')} value={zoomScale === null ? 'fit' : String(zoomScale)}
          onChange={(event) => { setZoomScale(event.currentTarget.value === 'fit' ? null : Number(event.currentTarget.value)) }}>
          <option value="fit">{t('ontologyFlow.fit')}</option>
          {ZOOM_LEVELS.map(level => <option key={level} value={level}>{Math.round(level * 100)}%</option>)}
        </select>
        <button type="button" onClick={() => { setFull(value => !value) }}>
          <ExpandIcon />{full ? t('ontologyFlow.exitFullscreen') : t('ontologyFlow.fullscreen')}
        </button>
        <button type="button" onClick={() => { setExportRequest(value => value + 1) }}>
          <DownloadIcon />{t('ontologyFlow.export')}
        </button>
      </div>
    </div>
    {state.kind === 'loading' ? <p className={css.message} role="status">{t('ontologyFlow.loading')}</p>
      : state.kind === 'error' ? <div className={css.message} role="alert">
        <p>{ontologyFlowErrorMessage(state.cause, t)}</p>
        <button type="button" onClick={() => { setRevision(value => value + 1) }}>{t('ontologyFlow.reload')}</button>
      </div>
        : spec === null || shownFlow === undefined ? <p className={css.message} role="status">{t('ontologyFlow.emptyFlows')}</p>
          : <div ref={canvasRef} className={css.canvas}>
            <div className={css.viewport} style={{
              width: size.width, height: size.height,
              transform: `translate(${offsetX}px, ${offsetY}px) scale(${scale})`,
            }}>
              <div key={graphKey} className={css.graph} style={{ width: size.width, height: size.height }}>
                <ChartView spec={spec} onDataClick={chooseNode} onZoomStep={changeZoom}
                  exportRequest={exportRequest} />
              </div>
            </div>
            {spec.nodes.length === 0 && <p className={css.empty}>{t('ontologyFlow.emptyNodes')}</p>}
            <div className={css.zoom} role="group" aria-label={t('ontologyFlow.zoomLabel')}>
              <button type="button" aria-label={t('ontology.zoomOut')} disabled={!canZoomOut}
                onClick={() => { changeZoom(-1) }}>−</button>
              <button type="button" aria-label={t('ontology.zoomIn')} disabled={!canZoomIn}
                onClick={() => { changeZoom(1) }}>+</button>
            </div>
          </div>}
  </section>
}
