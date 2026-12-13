/** 数据卡容器：完整读取后计算统计、分类图与分页明细；图表统一由 ChartView 渲染。 */
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import { ArchiveTable, type ArchiveSort } from '../../shared/ArchiveTable.tsx'
import { ChartView } from '../../charts/ChartView.tsx'
import { RecordPagination } from '../business-modules/RecordPagination.tsx'
import type { PersonalWidget } from './model.ts'
import { fieldLabel } from './field-labels.ts'
import { readWidgetData, type WidgetData } from './data-query-source.ts'
import { widgetBar, widgetCell, widgetStats } from './data-query-viewmodel.ts'
import css from './personal-pages.module.css'

/** 授权数据卡，失败明确提示且阻止预览发布；完整排序发生在明细分页之前。 */
export function DataQueryCard({ widget, t, onReady }: {
  readonly widget: PersonalWidget
  readonly t: WorkbenchT
  readonly onReady?: ((ready: boolean) => void) | undefined
}) {
  const [sort, setSort] = useState<ArchiveSort>()
  const [page, setPage] = useState(1)
  const [attempt, setAttempt] = useState(0)
  const [data, setData] = useState<WidgetData>()
  const [error, setError] = useState<string>()
  const querySignature = JSON.stringify({ path: widget.path, params: widget.params, view: widget.view, aggregate: widget.aggregate })
  useEffect(() => {
    const controller = new AbortController()
    setData(undefined); setError(undefined); setPage(1); onReady?.(false)
    void readWidgetData(widget, controller.signal).then((value) => {
      if (!controller.signal.aborted) setData(value)
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '数据读取失败')
    })
    return () => { controller.abort() }
  }, [querySignature, attempt])
  const labelOf = (key: string) => widget.labels?.[key] ?? data?.labels[key] ?? fieldLabel(key)
  const model = useMemo(() => {
    if (!data) return undefined
    try {
      const available = [...new Set(data.rows.flatMap(row => Object.keys(row)))].filter(key =>
        data.rows.some(row => widgetCell(row[key]) !== undefined))
      const keys = (widget.columns ?? available.slice(0, 6)).filter(key => available.includes(key)).slice(0, 8)
      const columns = keys.map(key => ({ key, label: labelOf(key) }))
      const rows = [...data.rows].sort((a, b) => {
        if (!sort) return 0
        const left = widgetCell(a[sort.key]), right = widgetCell(b[sort.key])
        const difference = typeof left === 'number' && typeof right === 'number' ? left - right
          : String(left ?? '').localeCompare(String(right ?? ''), 'zh-CN', { numeric: true })
        return difference * (sort.direction === 'asc' ? 1 : -1)
      })
      return { columns, rows, stats: widgetStats(widget, data.rows, data.total),
        chart: widget.view === 'bar' && data.rows.length ? widgetBar(widget, data.rows, labelOf) : undefined }
    } catch (reason) { return { error: reason instanceof Error ? reason.message : '图表配置无效' } }
  }, [data, widget, sort])
  const failed = error || (model && 'error' in model ? model.error : undefined)
  useEffect(() => { onReady?.(Boolean(data && model && !failed)) }, [data, model, failed, onReady])
  if (failed) return <div role="alert"><p>{failed}</p>
    <Button onClick={() => { setAttempt(value => value + 1) }}>{t('registration.retry')}</Button></div>
  if (!data || !model || 'error' in model) return <p role="status">{t('registration.loading')}</p>
  if (widget.view === 'stats') return model.stats.length ? <div className={css.statGrid}>
    {model.stats.map(({ key, value }) => <div key={key} className={css.statTile}>
      <strong className={css.statValue}>{value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}</strong>
      <span className={css.statLabel}>{key === 'total' ? t('personalPages.totalCount') : labelOf(key)}</span>
    </div>)}
  </div> : <p>{t('personalPages.dataEmpty')}</p>
  if (widget.view === 'bar') return model.chart ? <div className={css.queryChart}><ChartView spec={model.chart} /></div>
    : <p>{t('personalPages.dataEmpty')}</p>
  const pages = Math.max(1, Math.ceil(model.rows.length / 20)), current = Math.min(page, pages)
  return <div className={css.queryTable}>
    <div className={css.scroll}><ArchiveTable columns={model.columns} stickyHeader sort={sort}
      rows={model.rows.slice((current - 1) * 20, current * 20).map((row, index) => ({ key: typeof row.id === 'string' || typeof row.id === 'number' ? String(row.id) : `${current}:${index}`,
        cells: Object.fromEntries(model.columns.map(({ key }) => [key, widgetCell(row[key])])) }))}
      onSort={(key) => { setPage(1); setSort(previous => ({ key,
        direction: previous?.key === key && previous.direction === 'asc' ? 'desc' : 'asc' })) }} /></div>
    <div className={css.queryTotal}>当前结果总数 <strong>{data.total}</strong></div>
    <RecordPagination resource="record" page={current} pageCount={pages} canGoNext={current < pages} t={t}
      onPage={(next) => { if (Number.isSafeInteger(next) && next >= 1 && next <= pages) setPage(next) }} />
  </div>
}
