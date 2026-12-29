/** 渲染业务档案分页控件，不请求后台。 */
import { useCallback } from 'react'
import { Button, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular, Input, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ProcurementT } from '../procurement-center/model.ts'
import css from './business-modules.module.css'
import { recordPageNumbers } from './record-list-viewmodel.ts'

function PageNumberButton({ number, current, label, onPage }: {
  readonly number: number
  readonly current: number
  readonly label: string
  readonly onPage: (page: number) => void
}) {
  const select = useCallback(() => { onPage(number) }, [onPage, number])
  return <Button size="sm" variant={current === number ? 'outline' : 'toolbar'}
    aria-current={current === number ? 'page' : undefined} aria-label={label} onClick={select}>{number}</Button>
}

/** 显示分页状态、页码组以及前后翻页和指定页跳转。 */
export function RecordPagination({ page, pageCount, canGoNext, resource, t, onPage, ariaLabel }: {
  readonly page: number
  readonly pageCount: number | undefined
  readonly canGoNext: boolean
  readonly resource: 'record' | 'customer' | 'labor' | 'equipment' | 'contract'
  readonly t: ProcurementT
  readonly ariaLabel?: string
  readonly onPage: (page: number) => void
}) {
  const previous = t(`${resource}.previousPage`)
  const next = t(`${resource}.nextPage`)
  const goPrevious = useCallback(() => { onPage(page - 1) }, [onPage, page])
  const goNext = useCallback(() => { onPage(page + 1) }, [onPage, page])
  return <nav className={css.businessModulePagination} aria-label={ariaLabel ?? t(`${resource}.pagination`)}>
    <span aria-live="polite">{pageCount === undefined
      ? t(`${resource}.pageStatusUnknown`, { page })
      : t(`${resource}.pageStatus`, { page, pages: pageCount })}</span>
    <div className={css.businessModulePageNumbers}>
      <Tooltip label={previous} side="top" portal>
        <Button size="sm" variant="toolbar" icon={<IconChevronLeftOutlineRegular size={16} />} aria-label={previous}
          disabled={page <= 1} onClick={goPrevious} />
      </Tooltip>
      {recordPageNumbers(page, pageCount).map(number => <PageNumberButton key={number} number={number} current={page}
        label={t('record.pageNumber', { page: number })} onPage={onPage} />)}
      <Tooltip label={next} side="top" portal>
        <Button size="sm" variant="toolbar" icon={<IconChevronRightOutlineRegular size={16} />} aria-label={next}
          disabled={!canGoNext} onClick={goNext} />
      </Tooltip>
    </div>
    <form className={css.businessModuleJump} onSubmit={(event) => {
      event.preventDefault()
      onPage(Number(new FormData(event.currentTarget).get('page')))
    }}>
      <Input name="page" type="number" min={1} max={pageCount ?? 1_000_000} required
        aria-label={t('record.jumpPage')} placeholder={t('record.jumpPage')} />
      <Button type="submit" size="sm" variant="outline">{t('record.jump')}</Button>
    </form>
  </nav>
}
