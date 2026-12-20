/** 知识中心的本体浏览器，加载随包模型或用户选择的 RDF/XML 文件。 */
import { createPortal } from 'react-dom'
import { IconPlusOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DoclibT } from '../model.ts'
import type { Ontology } from './model.ts'
import { parseOntology } from './source.ts'
import { rootsOf, initialPath, pathTo } from './viewmodel.ts'
import { OntologyTree } from './OntologyTree.tsx'
import { ProcessDetail } from './ProcessDetail.tsx'
import { ParameterPanel } from './ParameterPanel.tsx'
import { TreeDivider } from './TreeDivider.tsx'
import { ControlDiagram } from './ControlDiagram.tsx'
import { classLayout } from './class-layout.ts'
import { useCanvasPan } from './use-canvas-pan.ts'
import { adjacentSteps, parameterTargets, type ParameterTarget } from './editor/parameter-links.ts'
import { EditorPanel } from './editor/EditorPanel.tsx'
import { saveEdit, type FileSession, type WritableHandle } from './editor/file-session.ts'
import { find, xmlDocument } from './editor/xml.ts'
import { bindings, type Edit } from './editor/operations.ts'
import { bundledSession } from './editor/bundled-session.ts'
import bundled from './default-model.json'
import { localizeOntologyData, setOntologyLocale } from './ontology-i18n.ts'
import css from './ontology.module.css'

interface ExplorerProps {
  readonly toolbar: ReactNode
  readonly treeHost?: HTMLElement | null | undefined
  readonly prepare: () => void
  readonly model: Ontology
  readonly flows: boolean
  readonly t: DoclibT
  readonly session: FileSession | undefined
  readonly save: (iri: string, edit: Edit) => Promise<void>
}
function Explorer({ model, flows, t, session, save, prepare, treeHost, toolbar }: ExplorerProps) {
  const [tab, setTab] = useState<'node' | 'binding' | undefined>()
  const [initialTarget, setInitialTarget] = useState<ParameterTarget>()
  const nodes = flows ? model.flows : model.classes
  const roots = useMemo(() => rootsOf(nodes), [nodes])
  const [path, setPath] = useState(() => flows ? initialPath(nodes, roots, model === bundled)
    : pathTo(nodes, roots, nodes.findIndex(n => n.iri === 'https://w3id.org/opm/iso19450#Process')))
  const [expanded, setExpanded] = useState(() => new Set(path.slice(0, -1).map((_, i) => path.slice(0, i + 1).join('/'))))
  const pan = useCanvasPan()
  const canvas = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [percent, resize] = useState(20)
  const [treeDetail, showTreeDetail] = useState(false)
  const [selected, inspect] = useState<number>()
  const detail = selected === undefined ? undefined : nodes[selected]
  const node = nodes[path.at(-1) ?? -1]
  const parentControl = detail ? node?.control : nodes[path.at(-2) ?? -1]?.control
  const neighbours = flows ? adjacentSteps(parentControl, selected ?? path.at(-1) ?? -1) : undefined
  const editNode = detail ?? node
  const iri = editNode?.iri ?? ''
  const element = useMemo(() => session && iri ? find(session.doc, iri) : undefined, [session, iri])
  const [query, search] = useState('')
  const focus = path.at(-1) ?? -1
  const layout = useMemo(() => flows ? undefined : classLayout(nodes, focus, t), [flows, nodes, focus, t])
  useEffect(() => {
    const area = canvas.current
    if (!area) return
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? area.clientHeight : 1
      const factor = Math.exp(-Math.max(-250, Math.min(250, event.deltaY * unit)) * 0.002)
      setZoom(value => Math.max(Math.min(value, 0.02), Math.min(4, value * factor)))
    }
    area.addEventListener('wheel', wheel, { passive: false })
    return () => { area.removeEventListener('wheel', wheel) }
  }, [path])
  const fit = () => {
    pan.reset()
    const area = canvas.current
    const picture = area?.querySelector<HTMLElement>('svg')?.parentElement ?? area?.firstElementChild
    if (!area || !(picture instanceof HTMLElement)) return
    const style = getComputedStyle(area)
    const width = area.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 2
    const height = area.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 2
    if (width > 0 && height > 0 && picture.offsetWidth && picture.offsetHeight) {
      setZoom(Math.min(width / picture.offsetWidth, height / picture.offsetHeight, 1))
      area.scrollTop = 0
      area.scrollLeft = 0
    }
  }
  const select = useCallback((next: number[]) => {
    pan.reset()
    inspect(undefined)
    showTreeDetail(true)
    if (flows && !session) prepare()
    setPath(next)
    setZoom(1)
    setExpanded(prev => new Set([...prev, ...next.slice(0, -1).map((_, i) => next.slice(0, i + 1).join('/'))]))
  }, [pan, flows, session, prepare])
  const toggle = useCallback((key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])
  const selectControl = useCallback((id: number) => { select(pathTo(nodes, roots, id)) }, [select, nodes, roots])
  const selectDetail = useCallback((id: number) => {
    setInitialTarget(undefined)
    inspect(id)
    if (!session) prepare()
  }, [session, prepare])
  const saveNode = useCallback((edit: Edit) => save(iri, edit), [save, iri])
  const closeEditor = useCallback(() => { setTab(undefined) }, [])
  const openBinding = useCallback((target: ParameterTarget) => { setInitialTarget(target); setTab('binding') }, [])
  const closeDetail = useCallback(() => { inspect(undefined); showTreeDetail(false) }, [])
  const tree = <>{toolbar}
    {!flows && <label className={css.search}>{t('doclib.owl.search')}<input type="search" value={query}
      placeholder={t('doclib.owl.searchHint')} onChange={(e) => { search(e.currentTarget.value) }} /></label>}
    <strong>{t(flows ? 'doclib.owl.tree' : 'doclib.owl.classTree')}</strong>
    {query.trim() && !flows ? <div className={css.matches}>{nodes.map((n, i) =>
      (n.label + ' ' + (n.iri ?? '')).toLowerCase().includes(query.trim().toLowerCase()) && <button key={i} title={n.iri}
        onClick={() => { search(''); select(pathTo(nodes, roots, i)) }}>{n.label}</button>)}</div> : <OntologyTree nodes={nodes} roots={roots} selected={path.join('/')} expanded={expanded} select={select} t={t}
      toggle={toggle} />}
  </>
  return <div className={css.body}>
    {treeHost === undefined ? <><aside className={css.sidebar} style={{ flexBasis: `${percent}%` }}>{tree}</aside>
      <TreeDivider percent={percent} resize={resize} t={t} /></>
      : treeHost && createPortal(<div className={css.railTree}>{tree}</div>, treeHost)}
    <section className={css.panel}>
      <header><strong>{node?.label ?? t('doclib.owl.none')}</strong>
        {editNode && (['node', 'binding'] as const).map(key =>
          <button key={key} aria-pressed={tab === key} onClick={() => {
            setInitialTarget(undefined)
            setTab(key)
            if (!session) prepare()
          }}>{t(`owlEdit.${key}`)}</button>)}
        <button disabled={path.length < 2} onClick={() => { select(path.slice(0, -1)) }}>‹ {t('doclib.personal.up')}</button>
        {detail?.control && selected !== undefined && <button onClick={() => {
          const earlier = path.indexOf(selected)
          select(earlier < 0 ? [...path, selected] : path.slice(0, earlier + 1))
        }}>{t('doclib.owl.openChild')}</button>}</header>
      <div className={css.workspace}>
        {node && <div key={path.join('/')} className={css.canvas} ref={canvas} {...pan.handlers}>
          <div className={css.drawing} style={{ zoom, translate: `${pan.offset.x / zoom}px ${pan.offset.y / zoom}px` }}>
            {layout ? <ControlDiagram layout={layout} nodes={nodes} selected={focus}
              select={selectControl} />
              : <ProcessDetail node={node} nodes={nodes} t={t} selected={selected} select={selectDetail} current={focus} />}</div></div>}
        {tab && !element ? <aside className={css.parameters} aria-live="polite"><strong>{t(`owlEdit.${tab}`)}</strong>
          <p>{t('owlEdit.preparing')}</p><button onClick={prepare}>{t('doclib.retry')}</button></aside>
          : tab && element && editNode ? <EditorPanel key={iri + tab} node={element} modelNode={editNode} classes={model.classes}
            initialTarget={initialTarget} before={nodes[neighbours?.before ?? -1]?.label} after={nodes[neighbours?.after ?? -1]?.label}
            t={t} tab={tab} save={saveNode} close={closeEditor} />
            : (detail || (flows && treeDetail)) && editNode && <ParameterPanel node={editNode} t={t}
              targets={element && parameterTargets(element, key => model.classes.find(c => c.iri === key)?.label ?? key)}
              links={element ? bindings(element) : []}
              open={openBinding}
              close={closeDetail} />}
      </div><div className={css.tools}>{(['in', 'out', 'reset'] as const).map((action, i) =>
        <button key={action} title={t(`doclib.owl.${action}`)} aria-label={t(`doclib.owl.${action}`)}
          onClick={() => { if (action === 'reset') fit(); else setZoom(value => Math.min(2, i ? value / 1.2 : value * 1.2)) }}>
          {['⊕', '⊖', '⛶'][i]}</button>)}</div>
    </section></div>
}

/** 视图和统计使用同一份索引，切换文件后重置树的选中状态。 */
export function OntologyWorkbench({ t, treeHost, locale = 'zh' }: {
  readonly t: DoclibT
  readonly treeHost?: HTMLElement | null
  readonly locale?: string
}) {
  setOntologyLocale(locale)
  const localizedBundled = useMemo(() => localizeOntologyData<Ontology>(bundled), [locale])
  const [model, setModel] = useState<Ontology>(() => localizeOntologyData<Ontology>(bundled))
  const usingBundled = useRef(true)
  const [flows, setFlows] = useState(true)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState(false)
  const [session, setSession] = useState<FileSession>()
  const [saved, setSaved] = useState(false)
  const saving = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  useEffect(() => {
    if (usingBundled.current) setModel(localizedBundled)
  }, [localizedBundled])
  const open = async (file: File, handle?: WritableHandle) => {
    const id = ++request.current
    try {
      const xml = await file.text()
      const next = parseOntology(xml)
      if (id !== request.current) return
      usingBundled.current = false
      setSession({ xml, doc: xmlDocument(xml), name: file.name, handle })
      setSaved(false)
      setModel(next)
      setFlows(next.flows.length > 0)
      setRevision(id)
      setError(false)
    } catch { if (id === request.current) setError(true) }
  }
  const prepare = useCallback(async () => {
    const id = request.current
    try {
      const source = await bundledSession()
      if (id === request.current) setSession(source)
    } catch { if (id === request.current) setError(true) }
  }, [])
  const pick = useCallback(async () => {
    if (!window.showOpenFilePicker) throw new Error('readonly')
    const [handle] = await window.showOpenFilePicker({ multiple: false,
      types: [{ description: t('doclib.owl.open'), accept: { 'application/xml': ['.owl', '.rdf', '.xml'] } }] })
    if (!handle) throw new DOMException('', 'AbortError')
    return handle
  }, [t])
  const choose = async () => {
    if (!window.showOpenFilePicker) { input.current?.click(); return }
    try {
      const handle = await pick()
      await open(await handle.getFile(), handle)
    } catch (err) { if (!(err instanceof DOMException && err.name === 'AbortError')) setError(true) }
  }
  const save = useCallback(async (iri: string, edit: Edit) => {
    if (!session || saving.current) throw new Error('busy')
    saving.current = true
    const id = request.current
    try {
      const handle = session.handle ?? await pick()
      const result = await saveEdit({ ...session, handle }, iri, edit)
      if (request.current === id) {
        setSession({ ...result.session, name: handle.name })
        setModel(result.model)
        setSaved(true)
      }
    } finally { saving.current = false }
  }, [session, pick])
  const prepareExplorer = useCallback(() => { void prepare() }, [prepare])
  const stats = { count: model.classes.length + model.flows.length + model.objects + model.data,
    class: model.classes.length, objects: model.objects, data: model.data }
  const toolbar = <div className={css.toolbar}>
    <button aria-pressed={!flows} onClick={() => { setFlows(false) }}>{t('doclib.owl.classes')}</button>
    <button aria-pressed={flows} onClick={() => { setFlows(true) }}>{t('doclib.owl.flows')}</button>
    <button className={css.openFile} title={t('doclib.owl.open')} aria-label={t('doclib.owl.open')} onClick={() => { void choose() }}>
      <IconPlusOutlineRegular size={16} />
    </button>
    <input type="file" hidden ref={input} accept=".owl,.rdf,.xml" onChange={(e) => {
      const file = e.currentTarget.files?.[0]
      e.currentTarget.value = ''
      if (file) void open(file)
    }} />
    <span>{session?.name || t('owlEdit.openHint')} {session?.name && !session.handle && t('owlEdit.readonly')} {saved && t('owlEdit.saved')}</span>
    {error && <div role="alert">{t('doclib.owl.invalid')}</div>}
  </div>
  return <div className={css.shell}>
    <div className={css.stats}>{(Object.keys(stats) as (keyof typeof stats)[]).map(key =>
      <span key={key}>{t(`doclib.owl.${key}`)} <b>{stats[key].toLocaleString()}</b></span>)}</div>
    <Explorer toolbar={toolbar} treeHost={treeHost} prepare={prepareExplorer} key={`${revision}/${flows}`} flows={flows} model={model} t={t} session={session} save={save} /></div>
}
