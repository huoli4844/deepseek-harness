/** 人力单据详情操作历史：按当前记录读取后台历史接口并翻译状态与动作。 */
import { useEffect, useMemo, useState } from 'react'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { fetchHrRecordHistory } from './hr-audit-source.ts'
import type { HrRecordHistoryEntry } from './hr-audit-model.ts'
import { hrHistoryRows } from './hr-audit-viewmodel.ts'
import type { HrResourceSchema } from './hr-resource-model.ts'
import css from './hr-record-history.module.css'

type HistoryState = 'loading' | 'ready' | 'failure'

/**
 * 渲染当前人力单据的操作历史；读取失败时显示状态与重试，不补造记录。
 * @param props - 资源标识、记录主键与资源契约。
 * @returns 操作历史区块。
 */
export function HrRecordHistory({ resource, recordId, schema }: {
  readonly resource: string
  readonly recordId: number | string
  readonly schema: HrResourceSchema | undefined
}) {
  const [state, setState] = useState<HistoryState>('loading')
  const [entries, setEntries] = useState<readonly HrRecordHistoryEntry[]>([])
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    void fetchHrRecordHistory(resource, recordId, controller.signal).then((value) => {
      if (controller.signal.aborted) return
      setEntries(value)
      setState('ready')
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setEntries([])
      setState('failure')
      if (!(error instanceof BusinessReadError)) console.warn('[yuanshu] human record history failed', error)
    })
    return () => { controller.abort() }
  }, [resource, recordId, attempt])
  const rows = useMemo(() => hrHistoryRows(entries, schema), [entries, schema])
  return <section className={css.history} aria-label="操作历史">
    <header className={css.header}>
      <h3>操作历史</h3>
      <span>按后台操作记录展示</span>
    </header>
    {state === 'loading' && <p className={css.message} role="status">正在读取操作历史…</p>}
    {state === 'failure' && <p className={css.message}>操作历史读取失败。
      <button type="button" className={css.retry} onClick={() => { setAttempt(value => value + 1) }}>重试</button></p>}
    {state === 'ready' && rows.length === 0 && <p className={css.message}>暂无操作历史。</p>}
    {state === 'ready' && rows.length > 0 && <ul className={css.list}>{rows.map(row => <li key={row.key} className={css.item}>
      <div className={css.row}>
        <span className={css.action}>{row.action}</span>
        {row.statusChange !== undefined && <span className={css.meta}>状态：{row.statusChange}</span>}
      </div>
      <div className={css.row}>
        <span className={css.meta}>{row.operatedAt}</span>
        {row.operator !== undefined && <span className={css.meta}>{row.operator}</span>}
      </div>
    </li>)}</ul>}
  </section>
}
