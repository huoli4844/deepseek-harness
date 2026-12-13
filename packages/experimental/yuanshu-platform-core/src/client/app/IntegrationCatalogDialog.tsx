/** 数据同步目录详情容器：分页检索并只读展示当前工具或接口定义。 */
import { useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal as Modal } from '../shared/BusinessFormModal.tsx'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { fetchIntegrationCatalog, fetchIntegrationDefinition } from './integration-api.ts'
import type { CatalogItem, CatalogPage, IntegrationTarget } from './integration-api.ts'
import { IntegrationDefinitionView } from './IntegrationDefinitionView.tsx'
import css from './IntegrationCatalogDialog.module.css'

interface Props {
  readonly target: IntegrationTarget | null
  readonly onClose: () => void
  readonly t: PropsLocale<'yuanshu.workbench'>['t']
}

function itemKey(item: CatalogItem): string { return item.name ?? `${item.method} ${item.path}` }

/** 详情弹窗同时提供列表、检索、分页和单项定义。 */
export function IntegrationCatalogDialog({ target, onClose, t }: Props) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState<CatalogPage>()
  const [selected, setSelected] = useState<CatalogItem>()
  const [definition, setDefinition] = useState<Record<string, unknown>>()
  const [loading, setLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState(false)
  const [detailError, setDetailError] = useState(false)

  useEffect(() => {
    if (!target) return
    const timer = setTimeout(() => { setQuery(search); setOffset(0) }, 250)
    return () => { clearTimeout(timer) }
  }, [search, target])

  useEffect(() => {
    if (!target) return
    let active = true
    setLoading(true)
    setError(false)
    void fetchIntegrationCatalog(target, query, offset).then((data) => {
      if (active) { setPage(data); setSelected(undefined); setDefinition(undefined) }
    }).catch(() => { if (active) { setError(true); setPage(undefined) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [target, query, offset])

  useEffect(() => {
    if (!target || !selected) return
    let active = true
    setDetailLoading(true)
    setDetailError(false)
    setDefinition(undefined)
    void fetchIntegrationDefinition(target, selected).then((data) => { if (active) setDefinition(data) })
      .catch(() => { if (active) setDetailError(true) })
      .finally(() => { if (active) setDetailLoading(false) })
    return () => { active = false }
  }, [target, selected])

  const close = () => { setSearch(''); setQuery(''); setOffset(0); setSelected(undefined); onClose() }
  return <Modal maxWidth={1000} open={target !== null}
    title={target === 'knowledge' ? t('sync.knowledgeDetails') : t('sync.apiDetails')}
    closeLabel={t('close')} onClose={close}>
    <div className={css.searchBar}>
      <input value={search} onChange={(event) => { setSearch(event.currentTarget.value) }}
        placeholder={t('sync.searchPlaceholder')} aria-label={t('sync.searchPlaceholder')} />
      <span>{t('sync.resultCount', { count: String(page?.total ?? 0) })}</span>
    </div>
    <div className={css.layout}>
      <section className={css.items} aria-label={t('sync.catalogList')}>
        {loading && <p className={css.notice}>{t('sync.loadingCatalog')}</p>}
        {error && <p className={css.error}>{t('sync.catalogFailed')}</p>}
        {!loading && !error && page?.items.length === 0 && <p className={css.notice}>{t('sync.emptyCatalog')}</p>}
        {!loading && page?.items.map((item, index) => <button key={itemKey(item)} type="button"
          className={css.item} data-selected={selected !== undefined && itemKey(item) === itemKey(selected)}
          onClick={() => { setSelected(item) }}>
          <span className={css.itemNumber}>{offset + index + 1}.</span>
          <span className={css.itemContent}>
            <span className={css.itemTitle}>{item.name ?? `${item.method} ${item.path}`}</span>
            <span className={css.itemSummary}>{item.summary || item.operationId || '—'}</span>
          </span>
        </button>)}
        <div className={css.pagination}>
          <Button variant="outline" disabled={loading || offset === 0} onClick={() => { setOffset(Math.max(0, offset - 30)) }}>
            {t('settings.pagePrev')}</Button>
          <span>{page ? t('settings.pageOf', { page: String(Math.floor(offset / 30) + 1),
            total: String(Math.max(1, Math.ceil(page.total / 30))) }) : '—'}</span>
          <Button variant="outline" disabled={loading || !page || offset + 30 >= page.total}
            onClick={() => { setOffset(offset + 30) }}>{t('settings.pageNext')}</Button>
        </div>
      </section>
      <section className={css.detail} aria-label={t('sync.definition')}>
        {!selected && <p className={css.notice}>{t('sync.selectItem')}</p>}
        {detailLoading && <p className={css.notice}>{t('sync.loadingDefinition')}</p>}
        {detailError && <p className={css.error}>{t('sync.definitionFailed')}</p>}
        {definition && target && <IntegrationDefinitionView definition={definition} target={target} t={t} />}
      </section>
    </div>
  </Modal>
}
