/** 人力单据对象工作区：加载分页记录与筛选，左侧对象列表、右侧详情与对象助手。 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ManagementTabs } from '../../shared/management/ManagementTabs.tsx'
import { BusinessReadError } from '../../shared/business-read.ts'
import { fetchHrRecordPage } from './hr-resource-source.ts'
import { hrResourceCards } from './hr-resource-viewmodel.ts'
import type { HrLoadState, HrRecordCard, HrRecordPage, HrResourceRef, HrResourceSchema } from './hr-resource-model.ts'
import { LIST_PAGE_SIZE, ListPagination } from '../../shared/ListPagination.tsx'
import css from './human-center.module.css'

/** 挂载时按资源读取一页单据；资源切换由父级 key 重新挂载，避免混用旧分页。 */
export function HrResourcePanel({ resources, resource, schema, onResourceChange, intro, onAskAssistant }: {
  readonly resources: readonly HrResourceRef[]
  readonly resource: string
  readonly schema: HrResourceSchema | undefined
  readonly onResourceChange: (resource: string) => void
  readonly intro?: ReactNode
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
}) {
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [keyword, setKeyword] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<HrRecordPage>()
  const [state, setState] = useState<HrLoadState>('loading')
  const [selectedKey, setSelectedKey] = useState('')
  const [question, setQuestion] = useState('')
  const selectedLabel = resources.find(item => item.id === resource)?.label ?? schema?.title ?? '单据'
  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    fetchHrRecordPage(resource, { page, pageSize: LIST_PAGE_SIZE, status, keyword }, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) { setResult(value); setState('ready') }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setResult(undefined)
        setState(error instanceof BusinessReadError && (error.status === 401 || error.status === 403) ? 'denied' : 'failure')
      })
    return () => { controller.abort() }
  }, [resource, page, status, keyword, attempt])
  const model = useMemo(() => hrResourceCards(schema, result?.items ?? []), [schema, result])
  const title = schema?.title ?? selectedLabel
  const cards = model.cards
  const selected = cards.find(card => String(card.key) === selectedKey) ?? cards[0]
  const total = result?.total
  const pageCount = total === undefined ? undefined : Math.max(1, Math.ceil(total / LIST_PAGE_SIZE))
  const changePage = useCallback((next: number) => { setPage(next); setSelectedKey('') }, [])
  const ask = (card: HrRecordCard, prompt: string): void => {
    const context = `当前对象：${title} · ${card.heading}${card.statusLabel === undefined ? '' : `（${card.statusLabel}）`}；`
      + (card.fields.length > 0 ? `字段：${card.fields.map(field => `${field.label}=${field.value}`).join('；')}。` : '暂无更多字段。')
    onAskAssistant?.(`请基于以下人力单据对象回答问题或生成核对摘要。\n${context}\n\n问题：${prompt}`)
  }
  return <>
    {intro}
    {resources.length > 1 && <ManagementTabs label="人力单据类型" value={resource} variant="segmented"
      onChange={onResourceChange} items={resources.map(item => ({ id: item.id, label: item.label }))} />}
    <div className={css.hrResourceWorkbench}>
      <section className={css.hrResourceList} aria-label={title}>
        <header className={css.hrResourceHeader}>
          <div><h2>{title}</h2><span>{total === undefined ? '正在读取记录' : `共 ${total} 条`}</span></div>
          {schema?.description !== undefined && schema.description !== '' && <small>{schema.description}</small>}
        </header>
        <form className={css.hrResourceFilters} onSubmit={(event) => {
          event.preventDefault()
          const input = new FormData(event.currentTarget).get('keyword')
          setKeyword(typeof input === 'string' ? input.trim() : '')
          setPage(1)
          setSelectedKey('')
        }}>
          {model.statusOptions.length > 0 && <label>状态
            <select value={status} onChange={(event) => { setStatus(event.currentTarget.value); setPage(1); setSelectedKey('') }}>
              {model.statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>}
          <label>关键字<input key={keyword} name="keyword" defaultValue={keyword} maxLength={100} placeholder="编号、名称、编码或月份" /></label>
          <button type="submit" className={css.hrPrimaryLink}>查询</button>
          {total !== undefined && <span className={css.hrResourceCount}>共 {total} 条</span>}
        </form>
        {state === 'denied' && <p className={css.alert} role="alert">当前账号没有该单据的查询权限。</p>}
        {state === 'failure' && <p className={css.alert} role="alert">单据读取失败。
          <button type="button" className={css.hrPrimaryLink} onClick={() => { setAttempt(value => value + 1) }}>重试</button></p>}
        {state === 'loading' && <p className={css.hrNotice} role="status">正在加载单据…</p>}
        {state === 'ready' && cards.length === 0 && <p className={css.hrNotice} role="status">暂无符合条件的记录。</p>}
        {cards.length > 0 && <div className={css.hrResourceRows} aria-busy={state === 'loading'}>
          {cards.map(card => <button type="button" key={card.key} className={css.hrResourceRow}
            aria-current={selected?.key === card.key ? 'true' : undefined}
            onClick={() => { setSelectedKey(String(card.key)); setQuestion('') }}>
            <span className={css.hrResourceRowMain}>
              <span className={css.hrResourceRowTitle}>{card.heading}
                {card.statusLabel !== undefined && <span className={css.hrTag} data-tone="accent">{card.statusLabel}</span>}
              </span>
              {card.fields.length > 0 && <span className={css.hrResourceRowMeta}>
                {card.fields.slice(0, 3).map(field => `${field.label}：${field.value}`).join(' · ')}
              </span>}
            </span>
            <span className={css.hrResourceRowSide}>{card.fields.length > 3 ? `+${card.fields.length - 3} 项` : ''}</span>
          </button>)}
        </div>}
        {pageCount !== undefined && <ListPagination page={Math.min(page, pageCount)} pageCount={pageCount}
          disabled={state === 'loading'} ariaLabel="人力单据分页" onPage={changePage} />}
      </section>
      <aside className={css.hrDetailPanel} aria-label="人力单据详情">
        {selected === undefined ? <p className={css.hrEmpty}>选择左侧记录查看字段与对象助手。</p> : <>
          <header className={css.hrDetailHeader}>
            <div className={css.hrDetailTitleRow}>
              <h2>{selected.heading}</h2>
              {selected.statusLabel !== undefined && <span className={css.hrTag} data-tone="accent">{selected.statusLabel}</span>}
            </div>
            <p className={css.hrDetailMeta}>{title}{schema?.description !== undefined && schema.description !== '' ? ` · ${schema.description}` : ''}</p>
          </header>
          <div className={css.hrDetailBody}>
            {selected.fields.length > 0 ? <dl className={css.hrFields}>{selected.fields.map(field =>
              <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
              : <p className={css.hrEmpty}>当前记录暂无更多可展示字段。</p>}
            {schema?.description !== undefined && schema.description !== '' && <p className={css.hrDetailMeta}>字段与状态按当前后台契约与字典展示；完整办理请以对应后台单据流程为准。</p>}
            <section className={css.hrAssistant} aria-label="人力助手">
              <header className={css.hrAssistantHead}><strong>人力助手 · 已带入当前记录字段</strong><span>{title}</span></header>
              <div className={css.hrAssistantPrompts}>
                {['这项记录的关键信息有哪些？', '生成这项记录的核对摘要'].map(prompt =>
                  <button type="button" key={prompt} className={css.hrAssistantPrompt}
                    disabled={onAskAssistant === undefined} onClick={() => { ask(selected, prompt) }}>{prompt}</button>)}
              </div>
              <form className={css.hrAssistantForm} onSubmit={(event) => {
                event.preventDefault()
                const value = question.trim()
                if (value === '' || onAskAssistant === undefined) return
                ask(selected, value)
                setQuestion('')
              }}>
                <input className={css.hrAssistantInput} aria-label="人力助手提问" placeholder="向人力助手提问，或描述要核对的事项…"
                  value={question} disabled={onAskAssistant === undefined} onChange={(event) => { setQuestion(event.target.value) }} />
                <button type="submit" className={css.hrAssistantSend}
                  disabled={onAskAssistant === undefined || question.trim() === ''}>发送</button>
              </form>
              {onAskAssistant === undefined && <p className={css.hrAssistantDisabled}>当前环境未连接人力助手，可先查看字段。</p>}
            </section>
          </div>
        </>}
      </aside>
    </div>
  </>
}
