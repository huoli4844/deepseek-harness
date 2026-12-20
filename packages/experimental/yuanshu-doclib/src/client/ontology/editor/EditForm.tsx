/** 单次只编辑一个节点、一项参数或一条关联。 */
import { useCallback } from 'react'
import type { DoclibT } from '../../model.ts'
import type { OntologyNode } from '../model.ts'
import type { Binding, Edit } from './operations.ts'
import { forms, formContract, formName } from './form-source.ts'
import type { ParameterTarget } from './parameter-links.ts'
import { ClausePicker } from './ClausePicker.tsx'
import { versionsOperation } from './evidence-source.ts'
import css from '../ontology.module.css'

interface Props {
  readonly draft: Edit
  readonly change: (edit: Edit) => void
  readonly classes: readonly OntologyNode[]
  readonly targets: readonly ParameterTarget[]
  readonly t: DoclibT
  readonly busy: boolean
  readonly cancel: () => void
  readonly submit: () => void
}
export function EditForm({ draft: d, change, classes, targets, t, busy, cancel, submit }: Props) {
  const text = (label: string, value: string, set: (s: string) => void, required = true) =>
    <label>{label}<input value={value} required={required} onChange={(e) => { set(e.target.value) }} /></label>
  const options = classes.map(c => c.iri && <option key={c.iri} value={c.iri}>{c.label}</option>)
  const chooseClause = useCallback((clause?: Binding['clause']) => {
    if (d.kind !== 'binding') return
    change({ ...d, value: { ...d.value, clause } })
  }, [d, change])
  const removing = 'remove' in d && d.remove
  return <form className={css.editForm} onSubmit={(e) => { e.preventDefault(); submit() }}><fieldset disabled={busy}>
    {removing ? <p>{t('owlEdit.confirmRemove')} {d.kind === 'binding' ? d.value.reference : d.kind === 'opm' ? d.iri : d.value.label}</p>
      : d.kind === 'node' ? <>
        {text(t('owlEdit.name'), d.label, (label) => { change({ ...d, label }) })}
        <label>{t('owlEdit.description')}<textarea value={d.description} onChange={(e) => { change({ ...d, description: e.target.value }) }} /></label>
      </> : d.kind === 'binding' ? <>
        <label>{t('owlEdit.target')}<select required={Boolean(d.value.target)} value={String(targets.findIndex(v =>
          v.key === d.value.target && (!d.value.direction || v.direction === d.value.direction)))} onChange={(e) => {
          const target = targets[Number(e.target.value)]
          if (target) change({ ...d, value: { ...d.value, target: target.key, direction: target.direction } })
        }}>
          {!d.value.target && <option value="-1">{t('owlEdit.thisNode')}</option>}{targets.map((v, i) =>
            <option key={i} value={i}>{t(`owlEdit.${v.direction}`)} · {v.label}</option>)}</select></label>
        <label>{t('owlEdit.source')}<select value={d.value.source} onChange={(e) => { change({ ...d, value: { ...d.value,
          clause: undefined, resultField: undefined, intent: undefined, reference: '', version: '', source: e.target.value === 'form' ? 'form' : e.target.value === 'api' ? 'api' : 'knowledge' } }) }}>
          {(['knowledge', 'api', 'form'] as const).map(k => <option key={k} value={k}>{t(`owlEdit.${k}`)}</option>)}</select></label>
        {d.value.source === 'api' && <label>{t('owlEdit.operationUse')}<select value={d.value.intent ?? 'read'}
          onChange={(event) => {
            const intent = event.target.value
            change({ ...d, value: { ...d.value, intent: intent === 'read' ? undefined : intent === 'exists' ? 'exists' : 'generate',
              reference: intent === 'generate' || d.value.intent === 'generate' ? '' : d.value.reference, resultField: undefined } })
          }}><option value="read">{t('owlEdit.read')}</option><option value="exists">{t('owlEdit.exists')}</option>
          <option value="generate">{t('owlEdit.generate')}</option></select></label>}
        {text(t('owlEdit.purpose'), d.value.purpose, (purpose) => { change({ ...d, value: { ...d.value, purpose } }) })}
        {d.value.source === 'form' || d.value.intent === 'generate' ? <>
          <label>{t(d.value.intent === 'generate' ? 'owlEdit.api' : 'owlEdit.form')}<select required value={d.value.reference} onChange={(e) => {
            change({ ...d, value: { ...d.value, reference: e.target.value, resultField: undefined } })
          }}><option value="">{t('owlEdit.pickForm')}</option>{Object.entries(forms).filter(([id]) => d.value.intent !== 'generate' || id.startsWith('post')).map(([id, f]) =>
              <option key={id} value={id}>{f === undefined ? '' : formName(f)}</option>)}</select></label>
          {d.value.source === 'form' && <label>{t('owlEdit.formField')}<select required value={d.value.resultField ?? ''} onChange={(e) => {
            change({ ...d, value: { ...d.value, resultField: e.target.value } })
          }}><option value="">{t('owlEdit.formField')}</option>{formContract(d.value.reference)?.fields.map(field =>
              <option key={field}>{field}</option>)}</select></label>}
        </> : text(t('owlEdit.ref'), d.value.reference, (reference) => { change({ ...d, value: { ...d.value, reference, clause: undefined, resultField: undefined, version: '' } }) })}
        {d.value.source === 'knowledge' && <ClausePicker key={d.value.reference} binding={d.value} t={t}
          choose={chooseClause} />}
        {d.value.source === 'api' && d.value.reference.trim() === versionsOperation && <label>{t('owlEdit.resultField')}
          <select value={d.value.resultField ?? 'total'} onChange={(event) => {
            change({ ...d, value: { ...d.value, resultField: event.target.value } })
          }}><option value="total">{t('owlEdit.total')}</option><option value="items">{t('owlEdit.items')}</option></select></label>}
        {text(t('owlEdit.version'), d.value.version, (version) => { change({ ...d, value: { ...d.value, version } }) }, false)}
      </> : d.kind === 'opm' ? <>
        <p>{t('owlEdit.shared')}</p>
        <select aria-label={t('owlEdit.type')} value={d.iri} onChange={(e) => { change({ ...d, iri: e.target.value }) }}>{options}</select>
        <select aria-label={t('owlEdit.role')} value={d.role} onChange={(e) => { change({ ...d, role: e.target.value }) }}>
          {(['hasInstrument', 'hasAgent', 'affects', 'consumes', 'yields'] as const).map(k =>
            <option value={k} key={k}>{t(`owlEdit.${k}`)}</option>)}</select>
      </> : <>
        {text(t('owlEdit.name'), d.value.label, (label) => { change({ ...d, value: { ...d.value, label } }) })}
        <label>{t('owlEdit.type')}<input list="ontology-types" required value={d.value.type} onChange={(e) => {
          change({ ...d, value: { ...d.value, type: e.target.value } })
        }} /><datalist id="ontology-types">{options}</datalist></label>
        {text(t('owlEdit.description'), d.value.description, (description) => { change({ ...d, value: { ...d.value, description } }) }, false)}
      </>}
    {!removing && (d.kind === 'opm' || (d.kind === 'parameter' && d.value.key)) &&
      <button type="button" onClick={() => { change({ ...d, remove: true }) }}>{t('owlEdit.remove')}</button>}
    <button type="submit">{t(removing ? 'owlEdit.confirm' : 'owlEdit.save')}</button>
    <button type="button" onClick={cancel}>{t('doclib.files.cancel')}</button>
  </fieldset></form>
}
