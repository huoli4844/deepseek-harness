/** 当前节点维护面板，文件写入成功后才收起编辑表单。 */
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import { useEffect, useRef, useState } from 'react'
import type { DoclibT } from '../../model.ts'
import type { OntologyNode } from '../model.ts'
import { bindings, signatures, type Edit } from './operations.ts'
import { restrictions } from './opm.ts'
import { direct, rdfs } from './xml.ts'
import { DocumentSamplePicker } from './DocumentSamplePicker.tsx'
import { parameterTargets, type ParameterTarget } from './parameter-links.ts'
import { formContract } from './form-source.ts'
import { ParameterLinkRow } from '../ParameterLinkRow.tsx'
import { BindingMatches } from './BindingMatches.tsx'
import { checkReference } from './match-source.ts'
import { EditForm } from './EditForm.tsx'
import { lookupMessage, sampleVersions, versionsOperation } from './evidence-source.ts'
import css from '../ontology.module.css'

export interface EditorProps {
  readonly node: Element
  readonly modelNode: OntologyNode
  readonly classes: readonly OntologyNode[]
  readonly t: DoclibT
  readonly save: (edit: Edit) => Promise<void>
  readonly tab: 'node' | 'binding'
  readonly initialTarget?: ParameterTarget | undefined
  readonly before?: string | undefined
  readonly after?: string | undefined
  readonly close: () => void
}
export function EditorPanel({ node, modelNode, classes, t, save, tab, close, before, after, initialTarget }: EditorProps) {
  const [selected, select] = useState<ParameterTarget | undefined>(initialTarget)
  const [draft, setDraft] = useState<Edit>()
  const [busy, setBusy] = useState(false)
  const [message, status] = useState('')
  const [tested, setTested] = useState<string>()
  const [results, setResults] = useState<Record<string, string | undefined>>({})
  const [samples, setSamples] = useState<Record<string, string>>({})
  const check = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => { check.current?.abort() }, [])
  const params = signatures(node)
  const opm = restrictions(node)
  const className = (iri: string) => classes.find(c => c.iri === iri)?.label ?? iri
  const targets = parameterTargets(node, className)
  const links = bindings(node)
  const current = targets.find(v => v.key === selected?.key && v.direction === selected.direction)
    ?? targets.find(v => !links.some(b => b.target === v.key && (!b.direction || b.direction === v.direction))) ?? targets[0]
  const visibleLinks = links.filter(b => !current || !b.target
    || (b.target === current.key && (!b.direction || b.direction === current.direction)))
  const add = (target: ParameterTarget, source: 'api' | 'knowledge' | 'form', reference = '', purpose = target.label) => {
    start({ kind: 'binding', value: { id: randomUUID(), source, reference, purpose, version: '', target: target.key, direction: target.direction } })
  }
  const submit = async () => {
    if (!draft || busy) return
    setBusy(true)
    try {
      await save(draft)
      if (draft.kind === 'binding') setResults(previous => ({ ...previous, [draft.value.id]: undefined }))
      setDraft(undefined); setTested(undefined); status(t('owlEdit.saved')) }
    catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') { status(''); return }
      const code = error instanceof Error ? error.message : ''
      status(t(code === 'readonly' ? 'owlEdit.needWritable' : code === 'conflict' ? 'owlEdit.conflict' : code === 'linked' ? 'owlEdit.linked' : 'owlEdit.failed'))
    } finally { setBusy(false) }
  }
  const start = (edit: Edit) => { check.current?.abort(); setTested(undefined); status(''); setDraft(edit) }
  return <aside className={css.parameters} aria-label={modelNode.label}>
    <header><strong>{modelNode.label}</strong><button disabled={busy} onClick={close} aria-label={t('doclib.detail.close')}>×</button></header>
    {draft ? <EditForm draft={draft} change={setDraft} classes={classes} targets={targets} t={t} busy={busy}
      cancel={() => { setDraft(undefined); status('') }} submit={() => { void submit() }} /> : tab === 'node' ? <>
      <button onClick={() => { start({ kind: 'node', label: modelNode.label, description: direct(node, rdfs, 'comment')[0]?.textContent ?? '' }) }}>
        {t('owlEdit.editNode')}</button>
      {modelNode.kind !== 'Class' && <>
        {(['hasInput', 'hasOutput'] as const).map(direction => <section key={direction}>
          <strong>{t(direction === 'hasInput' ? 'doclib.owl.inputs' : 'doclib.owl.outputs')}</strong>
          {params.filter(v => v.direction === direction).map(v => <button key={v.key}
            onClick={() => { start({ kind: 'parameter', value: v }) }}>{v.label}</button>)}
          <button onClick={() => { start({ kind: 'parameter', value: { key: '', direction, label: '', description: '', type: '' } }) }}>
            {t(direction === 'hasInput' ? 'owlEdit.addInput' : 'owlEdit.addOutput')}</button>
        </section>)}
        {opm.map(v => <button key={v.key} onClick={() => { start({ kind: 'opm', key: v.key, iri: v.iri, role: v.role }) }}>
          {className(v.iri)} · {t(`owlEdit.${v.role}`)}</button>)}
      </>}
    </> : <>
      {before && <p>{t('owlEdit.previousStep')} · {before}</p>}
      {(['input', 'output'] as const).map(direction => <section key={direction}>
        <strong>{t(`owlEdit.${direction}`)}</strong>
        {targets.filter(v => v.direction === direction).map(v => <ParameterLinkRow key={v.key} t={t} target={v} links={links} open={select}
          selected={current?.key === v.key && current.direction === direction} />)}
        {modelNode.kind !== 'Class' && <button onClick={() => { start({ kind: 'parameter', value: { key: '',
          direction: direction === 'input' ? 'hasInput' : 'hasOutput', label: '', type: '', description: '' } }) }}>
          {t(direction === 'input' ? 'owlEdit.addInput' : 'owlEdit.addOutput')}</button>}
      </section>)}
      {after && <p>{t('owlEdit.nextStep')} · {after}</p>}
      {current && <section><strong>{t(`owlEdit.${current.direction}`)} · {current.label}</strong>
        <BindingMatches key={JSON.stringify([current.key, current.direction])} target={current} links={links} t={t}
          choose={(row) => { start({ kind: 'binding', value: {
            id: randomUUID(), source: row.source, reference: row.reference, intent: row.intent, resultField: row.resultField,
            purpose: row.title, target: current.key, direction: current.direction, version: '',
          } }) }} />
        <button onClick={() => { add(current, 'form') }}>{t('owlEdit.form')}</button>
        <button onClick={() => { add(current, 'knowledge') }}>{t('owlEdit.addBinding')}</button>
      </section>}
      {visibleLinks.map(b => <section key={b.id}><strong>{b.purpose}</strong>
        <p>{targets.find(v => v.key === b.target)?.label ?? t('owlEdit.thisNode')}</p>
        <p>{t(`owlEdit.${b.source}`)} · {b.source === 'form' ? formContract(b.reference)?.name ?? b.reference : b.reference} {b.resultField} {b.version}</p>
        {b.clause && <p>{b.clause.path} · {b.clause.updatedAt}</p>}
        {b.source === 'api' && b.reference.trim() === versionsOperation && <DocumentSamplePicker
          t={t} id={samples[b.id] ?? ''} choose={(id) => {
            if (tested === b.id) { check.current?.abort(); setTested(undefined); status('') }
            setResults(previous => ({ ...previous, [b.id]: undefined }))
            setSamples(previous => ({ ...previous, [b.id]: id }))
          }} />}
        {tested !== b.id && <small>{results[b.id] ?? t('owlEdit.pending')}</small>}
        <button onClick={() => { start({ kind: 'binding', value: b }) }}>{t('owlEdit.edit')}</button>
        <button onClick={() => { start({ kind: 'binding', value: b, remove: true }) }}>{t('owlEdit.unlink')}</button>
        <button disabled={busy} onClick={() => {
          check.current?.abort()
          const controller = new AbortController()
          check.current = controller
          const finish = (text: string) => {
            if (controller.signal.aborted) return
            setResults(previous => ({ ...previous, [b.id]: text }))
            status(text)
          }
          setTested(b.id)
          if (b.target && !targets.some(p => p.key === b.target)) { status(t('owlEdit.localBad')); return }
          status(t('owlEdit.checking'))
          if (b.source === 'api' && b.reference.trim() === versionsOperation) {
            const id = samples[b.id]?.trim() ?? ''
            if (!/^[1-9]\d*$/u.test(id)) { status(t('owlEdit.needRecord')); return }
            const field = b.resultField ?? 'total'
            void sampleVersions(id, field, controller.signal).then((value) => {
              finish(t('owlEdit.sampleOk') + ' · ' + field + ' = ' + value)
            }, (error: unknown) => { finish(t(lookupMessage(error))) })
            return
          }
          void checkReference(b, controller.signal).then((result) => {
            finish(t(`owlEdit.${result}`))
          }, (error: unknown) => { finish(t(lookupMessage(error))) })
        }}>{t('owlEdit.test')}</button>
        {tested === b.id && <div role="status"><progress max={1} value={message === t('owlEdit.checking') ? undefined : 1} aria-label={t('owlEdit.test')} />{message}</div>}
      </section>)}
    </>}
    {busy && <progress aria-label={t('owlEdit.saving')} />}
    {!tested && message && <p role="status">{message}</p>}
  </aside>
}
