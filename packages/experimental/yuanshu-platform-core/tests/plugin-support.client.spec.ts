// @vitest-environment jsdom
/** 独立业务插件依赖的公共客户端导出回归：后台下发插件加载时这些导出必须可用。 */
import { describe, expect, it, vi } from 'vitest'

vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({
  RoleBusinessFlow: () => null,
  ChartView: () => null,
  ProjectTemplateBrowser: () => null,
  recordRefreshedAccess: () => undefined,
  sameRefreshedAccess: (initial: string | null, current: string | null) => initial !== null && initial === current,
}))

import * as support from '../src/client/index.ts'

/** 后台租户插件客户端实际引用的公共导出名称。 */
const REQUIRED_EXPORTS = [
  'ArchiveTable', 'BusinessReadError', 'BusinessWriteError', 'BusinessWriteModal', 'ChartHover', 'ChartView',
  'DecisionOverview', 'LIST_PAGE_SIZE', 'ListPagination', 'ManagementPeriodControls', 'ManagementTabs',
  'ProjectTemplateBrowser', 'RecordPagination', 'RecordWorkbench', 'RoleBusinessFlow', 'SummaryDetails', 'TodosCard',
  'WorkbenchModal', 'accessAllows', 'bindAssistantSession', 'boundedRead', 'businessObject', 'compactWriteBody',
  'completeBusinessRows', 'createAccessRead', 'createIdentityRead', 'createLocaleScope', 'fetchOrganizationMembers',
  'fetchOrganizationTree', 'fetchTodoSnapshot', 'financeMonth', 'financeMonths', 'formatBeijingDateTime',
  'hasEnterpriseLogin', 'isHangyuTenant', 'loadBudgetPortfolio', 'managementDate', 'managementId',
  'managementMoneyCents', 'pageWindow', 'payrollDecision', 'periodContains', 'periodLabel', 'periodMonths',
  'projectDetailTabLabel', 'projectDetailTabs', 'queryBusinessResource', 'readCurrentEmployeeId',
  'sameRefreshedAccess', 'scopedBusinessRead', 'updateOrganizationMemberDepartment', 'useLocaleId', 'useLocaleText',
  'verifiedSalary', 'workbenchChinese', 'writeBusinessResource',
] as const

describe('独立插件公共导出', () => {
  it('保留后台租户插件依赖的读写、身份与业务导出', () => {
    const missing = REQUIRED_EXPORTS.filter(name => support[name] === undefined)
    expect(missing).toEqual([])
  })
})
