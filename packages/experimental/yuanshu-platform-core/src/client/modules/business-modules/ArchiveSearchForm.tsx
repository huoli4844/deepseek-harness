/** 渲染客户档案的组合筛选表单，不请求档案。 */
import { Button, IconSearchOutlineRegular, Input } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { RecordListFilters } from './record-list-query.ts'
import css from './business-modules.module.css'

/** 渲染客户档案的结构化筛选控件。 */
export function ArchiveSearchForm({ t, ready, onSearch, onCreate }: {
  readonly t: WorkbenchT
  readonly ready: boolean
  readonly onSearch: (filters: RecordListFilters) => void
  readonly onCreate: () => void
}) {
  return <form className={css.archiveSearch} aria-label={t('customer.search')} onSubmit={(event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const get = (key: string) => {
      const value = fields.get(key)
      return typeof value === 'string' ? value.trim() : ''
    }
    onSearch({ code: get('code'), name: get('name'), contactPerson: get('contactPerson'), category: '' })
  }}>
    <div className={css.archiveSearchFields}>
      <label className={css.businessModuleSelect}>
        {t('customer.code')}
        <Input name="code" maxLength={100} />
      </label>
      <label className={css.businessModuleSelect}>
        {t('customer.name')}
        <Input name="name" maxLength={100} />
      </label>
      <label className={css.businessModuleSelect}>
        {t('customer.contactPerson')}
        <Input name="contactPerson" maxLength={100} />
      </label>
    </div>
    <div className={css.businessModuleActions}>
      <Button type="submit" variant="primary" aria-label={t('record.search')} icon={<IconSearchOutlineRegular />} />
      <Button type="button" variant="outline" disabled={!ready} onClick={onCreate}>{t('customer.add')}</Button>
    </div>
  </form>
}
