/** 知识中心的本体浏览器，加载随包模型或用户选择的 RDF/XML 文件。 */
import { useEffect, useMemo, useRef, useState } from 'react'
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
import bundled from './default-model.json'
import css from './ontology.module.css'

function Explorer({ model, flows, t }: { readonly model: Ontology; readonly flows: boolean; readonly t: DoclibT }) {
  const nodes = flows ? model.flows : model.classes
  const roots = useMemo(() => rootsOf(nodes), [nodes])
  const [path, setPath] = useState(() => flows ? initialPath(nodes, roots, model === bundled)
    : pathTo(nodes, roots, nodes.findIndex(n => n.iri === 'https://w3id.org/opm/iso19450#Process')))
  const [expanded, setExpanded] = useState(() => new Set(path.slice(0, -1).map((_, i) => path.slice(0, i + 1).join('/'))))
  const pan = useCanvasPan()
  const canvas = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [percent, resize] = useState(20)
  const [selected, inspect] = useState<number>()
  const detail = selected === undefined ? undefined : nodes[selected]
  const node = nodes[path.at(-1) ?? -1]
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
  const select = (next: number[]) => {
    pan.reset()
    inspect(undefined)
    setPath(next)
    setZoom(1)
    setExpanded(prev => new Set([...prev, ...next.slice(0, -1).map((_, i) => next.slice(0, i + 1).join('/'))]))
  }
  return <div className={css.body}><aside className={css.sidebar} style={{ flexBasis: `${percent}%` }}>
    {!flows && <label className={css.search}>{t('doclib.owl.search')}<input type="search" value={query}
      placeholder={t('doclib.owl.searchHint')} onChange={(e) => { search(e.currentTarget.value) }} /></label>}
    <strong>{t(flows ? 'doclib.owl.tree' : 'doclib.owl.classTree')}</strong>
    {query.trim() && !flows ? <div className={css.matches}>{nodes.map((n, i) =>
      (n.label + ' ' + (n.iri ?? '')).toLowerCase().includes(query.trim().toLowerCase()) && <button key={i} title={n.iri}
        onClick={() => { search(''); select(pathTo(nodes, roots, i)) }}>{n.label}</button>)}</div> : <OntologyTree nodes={nodes} roots={roots} selected={path.join('/')} expanded={expanded} select={select} t={t}
      toggle={(key) => { setExpanded((prev) => {
        const next = new Set(prev)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
      }) }} />}
  </aside><TreeDivider percent={percent} resize={resize} t={t} /><section className={css.panel}>
    <header><strong>{node?.label ?? t('doclib.owl.none')}</strong>
      <button disabled={path.length < 2} onClick={() => { select(path.slice(0, -1)) }}>‹ {t('doclib.personal.up')}</button>
      {detail?.control && selected !== undefined && <button onClick={() => {
        const earlier = path.indexOf(selected)
        select(earlier < 0 ? [...path, selected] : path.slice(0, earlier + 1))
      }}>{t('doclib.owl.openChild')}</button>}</header>
    <div className={css.workspace}>
      {node && <div key={path.join('/')} className={css.canvas} ref={canvas} {...pan.handlers}>
        <div className={css.drawing} style={{ zoom, translate: `${pan.offset.x / zoom}px ${pan.offset.y / zoom}px` }}>
          {layout ? <ControlDiagram layout={layout} nodes={nodes} selected={focus} select={(id) => { select(pathTo(nodes, roots, id)) }} />
            : <ProcessDetail node={node} nodes={nodes} t={t} selected={selected} select={inspect} current={focus} />}</div></div>}
      {detail && <ParameterPanel node={detail} t={t} close={() => { inspect(undefined) }} />}
    </div><div className={css.tools}>{(['in', 'out', 'reset'] as const).map((action, i) =>
      <button key={action} title={t(`doclib.owl.${action}`)} aria-label={t(`doclib.owl.${action}`)}
        onClick={() => { if (action === 'reset') fit(); else setZoom(value => Math.min(2, i ? value / 1.2 : value * 1.2)) }}>
        {['⊕', '⊖', '⛶'][i]}</button>)}</div>
  </section></div>
}

/** 视图和统计使用同一份索引，切换文件后重置树的选中状态。 */
export function OntologyWorkbench({ t }: { readonly t: DoclibT }) {
  const [model, setModel] = useState<Ontology>(bundled)
  const [flows, setFlows] = useState(true)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const open = async (file: File) => {
    const id = ++request.current
    try {
      const next = parseOntology(await file.text())
      if (id !== request.current) return
      setModel(next)
      setFlows(next.flows.length > 0)
      setRevision(id)
      setError(false)
    } catch { if (id === request.current) setError(true) }
  }
  const stats = { count: model.classes.length + model.flows.length + model.objects + model.data,
    class: model.classes.length, objects: model.objects, data: model.data }
  return <div className={css.shell}><div className={css.toolbar}>
    <button aria-pressed={!flows} onClick={() => { setFlows(false) }}>{t('doclib.owl.classes')}</button>
    <button aria-pressed={flows} onClick={() => { setFlows(true) }}>{t('doclib.owl.flows')}</button>
    <button onClick={() => input.current?.click()}>{t('doclib.owl.open')}</button>
    <input type="file" hidden ref={input} accept=".owl,.rdf,.xml" onChange={(e) => {
      const file = e.currentTarget.files?.[0]
      e.currentTarget.value = ''
      if (file) void open(file)
    }} />
    <div className={css.stats}>{(Object.keys(stats) as (keyof typeof stats)[]).map(key =>
      <span key={key}>{t(`doclib.owl.${key}`)} <b>{stats[key].toLocaleString()}</b></span>)}</div>
  </div>{error && <div role="alert">{t('doclib.owl.invalid')}</div>}
  <Explorer key={`${revision}/${flows}`} flows={flows} model={model} t={t} /></div>
}
