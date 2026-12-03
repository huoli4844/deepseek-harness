/** 手工输入 ID 或按编号查找，员工选定后才将候选交给当前关联。 */
import { IconSearchOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useEffect, useRef, useState } from 'react'
import type { DoclibT } from '../../model.ts'
import { lookupMessage } from './evidence-source.ts'
import { searchControlledDocuments } from './controlled-documents-source.ts'

interface Props {
  readonly t: DoclibT
  readonly id: string
  readonly choose: (id: string) => void
}

export function DocumentSamplePicker({ t, id, choose }: Props) {
  const [keyword, setKeyword] = useState('')
  const [result, setResult] = useState<Awaited<ReturnType<typeof searchControlledDocuments>>>()
  const [message, setMessage] = useState('')
  const active = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => active.current?.abort(), [])

  async function search(page: number) {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setMessage(t('doclib.loading'))
    setResult(undefined)
    choose('')
    try {
      const response = await searchControlledDocuments(keyword, page, controller.signal)
      if (controller.signal.aborted) return
      setResult(response)
      setMessage(response.rows.length ? '' : t('owlEdit.noCandidates'))
    } catch (error) {
      if (!controller.signal.aborted) setMessage(t(lookupMessage(error)))
    }
  }

  return <div>
    <form onSubmit={(event) => { event.preventDefault(); if (keyword.trim()) void search(1) }}>
      <label>{t('owlEdit.documentCode')}<input type="search" value={keyword} onChange={(event) => {
        active.current?.abort()
        setResult(undefined)
        setMessage('')
        choose('')
        setKeyword(event.target.value)
      }} /></label>
      <button type="submit" disabled={!keyword.trim()} aria-label={t('doclib.search')} title={t('doclib.search')}><IconSearchOutlineRegular /></button>
    </form>
    {message && <p role="status">{message}</p>}
    {result && <>
      {result.rows.length > 0 && <label>{t('owlEdit.chooseRecord')}<select value={result.rows.some(row => row.id === id) ? id : ''}
        onChange={(event) => { choose(event.target.value) }}>
        <option value="">{t('owlEdit.chooseRecord')}</option>
        {result.rows.map(row => <option key={row.id} value={row.id}>{row.code} · {row.name} · {row.id}</option>)}
      </select></label>}
      {result.page > 1 && <button onClick={() => { void search(result.page - 1) }}>{t('doclib.previousPage')}</button>}
      {result.more && <button onClick={() => { void search(result.page + 1) }}>{t('doclib.nextPage')}</button>}
    </>}
    <label>{t('owlEdit.recordId')}<input inputMode="numeric" value={id} onChange={(event) => {
      active.current?.abort()
      setMessage('')
      choose(event.target.value)
    }} /></label>
  </div>
}
