/** 财务中心底部复用合同项目查询、卡片、列表和分页。 */
import type { WorkbenchT } from '../../app/page-api.ts'
import { ContractRecords } from '../business-modules/ContractRecords.tsx'
import { useContracts } from '../business-modules/use-contracts.ts'
import css from './finance-center.module.css'

export function FinanceContractLedger({ t }: { readonly t: WorkbenchT }) {
  const contracts = useContracts()
  return <section className={css.contractLedger} aria-label="项目合同查询">
    <ContractRecords view={contracts.view} onView={contracts.changeView} result={contracts.result}
      loading={contracts.loading} error={contracts.error} queried={contracts.queried} page={contracts.page}
      pageCount={contracts.pageCount} sort={contracts.sort} t={t}
      onSearch={contracts.search} onSort={contracts.sortBy} onPage={contracts.goToPage}
      onRetry={contracts.retry} />
  </section>
}
