/** 核对当前文档原文，选定的段落保留在草稿中，随表单统一保存。 */
import { useEffect, useRef, useState } from 'react'
import type { DoclibT } from '../../model.ts'
import { digest, lookupMessage, readClauses } from './evidence-source.ts'
import type { Binding } from './operations.ts'

type Clause = NonNullable<Binding['clause']>
export function ClausePicker({ binding, choose, t }: {
  binding: Binding
  choose: (clause?: Clause) => void
  t: DoclibT
}) {
  const [rows, setRows] = useState<{ text: string; clause: Clause }[]>([])
  const [message, setMessage] = useState('')
  const active = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => active.current?.abort(), [])
  async function load() {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setMessage(t('owlEdit.checking'))
    setRows([])
    try {
      const { rows: paragraphs, tenant, updatedAt } = await readClauses(binding.reference.trim(), controller.signal)
      const result = await Promise.all(paragraphs.map(async ({ path, text }) => ({
        text, clause: { path, tenant, updatedAt, hash: await digest(text) },
      })))
      if (controller.signal.aborted) return
      setRows(result)
      setMessage(result.length ? '' : t('owlEdit.noText'))
    } catch (error) {
      if (!controller.signal.aborted) setMessage(t(lookupMessage(error)))
    }
  }
  const selected = rows.find(row => row.clause.path === binding.clause?.path && row.clause.hash === binding.clause.hash)
  return <section>
    <button type="button" disabled={!binding.reference.trim()} onClick={() => { void load() }}>{t('owlEdit.loadClause')}</button>
    {binding.clause && <p>{binding.clause.path} · {binding.clause.updatedAt || t('owlEdit.versionUnknown')}
      <button type="button" onClick={() => { choose() }}>{t('owlEdit.clearClause')}</button></p>}
    {rows.length > 0 && <label>{t('owlEdit.pickClause')}<select value={selected?.clause.path ?? ''} onChange={(event) => {
      choose(rows.find(row => row.clause.path === event.target.value)?.clause)
    }}><option value="">{t('owlEdit.pickClause')}</option>
      {rows.map(row => <option key={row.clause.path} value={row.clause.path}>{row.text.slice(0, 100)}</option>)}</select></label>}
    {selected && <blockquote>{selected.text}</blockquote>}
    {message && <p role="status">{message}</p>}
  </section>
}
