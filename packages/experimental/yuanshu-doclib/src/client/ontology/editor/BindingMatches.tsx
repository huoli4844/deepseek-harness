/** 当前参数自动检索候选，员工可修改关键词或来源后再确认。 */
import { useEffect, useMemo, useState } from 'react'
import { fetchDocuments } from '../../source.ts'
import type { DoclibT } from '../../model.ts'
import { candidateKey, catalogCandidates, type Candidate } from './candidate-links.ts'
import type { ParameterTarget } from './parameter-links.ts'
import type { Binding } from './operations.ts'

interface Props {
  readonly target: ParameterTarget
  readonly links: readonly Binding[]
  readonly t: DoclibT
  readonly choose: (candidate: Candidate) => void
}

export function BindingMatches({ target, links, t, choose }: Props) {
  const [query, setQuery] = useState(target.label)
  const [selected, select] = useState('')
  const [retry, refresh] = useState(0)
  const [remote, setRemote] = useState<{ query: string; rows: Candidate[]; failed?: boolean }>()
  const keyword = query.trim()
  const local = useMemo(() => catalogCandidates(keyword, target.direction), [keyword, target.direction])
  useEffect(() => {
    if (!keyword) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const page = await fetchDocuments({ collectionId: '', keyword, page: 1, pageSize: 6 }, controller.signal)
        if (!controller.signal.aborted) setRemote({ query: keyword, rows: page.list.filter(d => d.id && d.title).map(d => ({
          source: 'knowledge', reference: d.id, title: d.title, score: d.title.includes(keyword) ? keyword.length + 2 : 1,
        })) })
      } catch {
        if (!controller.signal.aborted) setRemote({ query: keyword, rows: [], failed: true })
      }
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [keyword, retry])
  const ready = remote?.query === keyword
  const rows = [...local, ...(ready ? remote.rows : [])].filter(row => !links.some(b =>
    b.target === target.key && (!b.direction || b.direction === target.direction) && b.source === row.source
    && b.reference === row.reference && b.resultField === row.resultField && b.intent === row.intent)).sort((a, b) => b.score - a.score)
  const proposed = rows.find(row => candidateKey(row) === selected) ?? rows[0]
  return <section>
    <label>{t('owlEdit.keyword')}<input value={query} onChange={(e) => { setQuery(e.target.value); select(''); setRemote(undefined) }} /></label>
    {keyword && !ready && <p role="status">{t('owlEdit.findingSources')}</p>}
    {ready && remote.failed && <p role="alert">{t('owlEdit.knowledgeFailed')}
      <button onClick={() => { setRemote(undefined); refresh(v => v + 1) }}>{t('doclib.retry')}</button></p>}
    {proposed ? <><label>{t('owlEdit.proposed')}<select value={candidateKey(proposed)} onChange={(e) => { select(e.target.value) }}>
      {rows.map(row => <option key={candidateKey(row)} value={candidateKey(row)}>
        {t(`owlEdit.${row.intent ?? row.source}`)} · {row.title}{row.resultField && ' · ' + row.resultField}
      </option>)}</select></label>
    <p>{proposed.reference}</p><button onClick={() => { choose(proposed) }}>{t('owlEdit.reviewProposed')}</button></>
      : ready && <p>{t('owlEdit.noCandidates')}</p>}
  </section>
}
