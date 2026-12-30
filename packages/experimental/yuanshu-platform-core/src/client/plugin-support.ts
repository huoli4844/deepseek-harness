/** 独立插件公共能力出口：复用已授权数据与纯函数，不挂载工作台页面。 */
export { zh, en } from './core/locales/locales.ts'
export { zh as workbenchChinese } from './core/locales/locales.ts'
export type { WorkbenchKey } from './core/locales/locales.ts'
export type { WorkbenchT } from './app/page-api.ts'
export { RoleBusinessFlow, ChartView, ProjectTemplateBrowser } from '@deepseek-ai/dsh-yuanshu-doclib/client'
export type { FlowCatalog, FlowEdge, FlowGroup, FlowNode, RoleBusinessFlowRole, ChartSpec, StageTemplateDraft } from '@deepseek-ai/dsh-yuanshu-doclib/client'
export { TodosCard } from './modules/todos/TodosCard.tsx'

/** 共享表格、图表悬停与详情组件。 */
export { ArchiveTable } from './shared/ArchiveTable.tsx'
export type { ArchiveCellTag, ArchiveColumn, ArchiveRow, ArchiveSort } from './shared/ArchiveTable.tsx'
export { ChartHover } from './shared/ChartHover.tsx'
export { SummaryDetails } from './shared/SummaryDetails.tsx'
export { ListPagination, pageWindow, LIST_PAGE_SIZE } from './shared/ListPagination.tsx'

/** 共享读写与身份能力。 */
export { BusinessWriteModal } from './shared/BusinessWriteModal.tsx'
export { WorkbenchModal } from './shared/BusinessFormModal.tsx'
export { BusinessWriteError, compactWriteBody, isWriteDenied, writeBusinessResource } from './shared/business-write.ts'
export type { BusinessWriteAction, BusinessWriteField, BusinessWriteValues } from './shared/business-write.ts'
export { BusinessReadError, businessObject, queryBusinessResource, scopedBusinessRead } from './shared/business-read.ts'
export { completeBusinessRows } from './shared/business-collection.ts'
export type { BusinessRecord } from './shared/business-collection.ts'
export { boundedRead } from './shared/bounded-read.ts'
export { accessAllows, createAccessRead, createIdentityRead, readCurrentEmployeeId } from './shared/personal-identity.ts'
export type { PersonalAccess } from './shared/personal-identity.ts'
export { sameRefreshedAccess } from './token-refresh.ts'
export { RecordWorkbench } from './shared/RecordWorkbench.tsx'
export type { RecordWorkbenchAction, RecordWorkbenchItem, RecordWorkbenchRead } from './shared/RecordWorkbench.tsx'

/** 管理看板通用组件与期间模型。 */
export { ManagementTabs } from './shared/management/ManagementTabs.tsx'
export { ManagementToolbar } from './shared/management/ManagementToolbar.tsx'
export { SnapshotTable } from './shared/management/SnapshotTable.tsx'
export { DecisionOverview } from './shared/management/DecisionOverview.tsx'
export { ManagementPeriodControls } from './shared/management/ManagementPeriodControls.tsx'
export type { DecisionIssue, DecisionMetric } from './shared/management/model.ts'
export type { ManagementPeriod } from './shared/management/period-model.ts'
export { periodContains, periodLabel, periodMonths } from './shared/management/period-viewmodel.ts'
export { managementDate, managementId, managementMoneyCents } from './shared/management/values.ts'

/** 日期与薪酬公共计算。 */
export { formatBeijingDateTime } from './shared/beijing-time.ts'
export { financeMonth, financeMonths } from './shared/finance-dates.ts'
export { salaryCents, verifiedSalary, payrollDecision } from './shared/payroll-viewmodel.ts'
export type { PayrollRead, PayrollSnapshotLike } from './shared/payroll-viewmodel.ts'

/** 项目共享模型与导航。 */
export type { ProjectCardData } from './shared/project-model.ts'
export { projectDetailTabs, projectDetailTabLabel } from './shared/project-navigation.ts'
export type { LegacyProjectDetailTab, ProjectDetailTab } from './shared/project-navigation.ts'
export { RecordPagination } from './modules/business-modules/RecordPagination.tsx'
export { loadBudgetPortfolio } from './modules/business-modules/budget-api.ts'

/** 组织公共读取与日历能力（个人页等复用）。 */
export { fetchOrganizationMembers, fetchOrganizationTree, fetchOrganizationRoles, updateOrganizationMember,
  updateOrganizationMemberStatus, updateOrganizationMemberDepartment, updateOrganizationMemberRoles,
  deleteOrganizationMember } from './modules/business-modules/organization-api.ts'
export type { DepartmentNode, OrganizationMember, OrganizationRole, OrganizationTree, MemberDraft } from './modules/business-modules/organization-model.ts'

export { beijingDate, moveDate, weekStart } from './modules/business-modules/project-registration-viewmodel.ts'
export { weeksInMonth, moveMonth } from './modules/business-modules/weekly-items-viewmodel.ts'
export { lunarLabel, isoLunarLabel } from './core/lunar.ts'
export { loadCalendarDailyReport, loadDailyCalendar, saveCalendarDailyReport } from './modules/business-modules/daily-report-calendar-source.ts'
export type { DailyCalendarReport, DailyReportDraft, DailyReportEvidenceRef, SaveCalendarDailyReportInput } from './modules/business-modules/daily-report-calendar-source.ts'
export { loadWeekly, saveWeekly, submitWeekly, listLaborMonth, saveLabor, deleteLabor } from './modules/business-modules/project-registration-api.ts'
export type { LaborMonthData, LaborWriteResult } from './modules/business-modules/project-registration-api.ts'
export type { LaborDraft, LaborRecord, RegistrationProject, WeeklySnapshot } from './modules/business-modules/project-registration-model.ts'
export { laborTypes, validLaborHours, registrationWriteError } from './modules/business-modules/project-registration-viewmodel.ts'
export { parseCompletedRows, parsePlanRows, parseRiskRows } from './modules/business-modules/weekly-report-rows.ts'
export { calendarToday, isoOf, useCalendarItems } from './modules/calendar/calendar-shared.ts'
export type { CalendarItem } from './modules/calendar/calendar-shared.ts'
export { calendarItemSummary } from './modules/calendar/calendar-viewmodel.ts'
export { CalendarItemForm } from './modules/calendar/CalendarItemForm.tsx'

export { default as reportCalendarStyles } from './modules/business-modules/report-calendar.module.css'
export { default as registrationStyles } from './modules/business-modules/project-registration.module.css'
export { default as engineeringCalendarStyles } from './modules/calendar/Calendar.module.css'
export { useFloatingAssistant } from './app/use-floating-assistant.ts'
export { FloatingAssistantHandles } from './app/FloatingAssistantHandles.tsx'
export { AssistantWorkspaceProvider } from './app/AssistantWorkspace.tsx'
export { RailWorkspaceTree } from './app/RailWorkspaceTree.tsx'

export { isHangyuTenant } from './app/startup-panel.ts'
export { PluginWorkItems } from './shared/PluginWorkItems.tsx'
export type {
  PluginWorkItemsProps,
  PluginWorkItemsState,
} from './shared/PluginWorkItems.tsx'
export type {
  MyWorkContributionData,
  MyWorkContributionDataState,
  MyWorkContributionDefinition,
  MyWorkContributionEntry,
  MyWorkContributionItemsSource,
  MyWorkContributionPlacement,
  MyWorkContributionProps,
  MyWorkContributionService,
  PluginWorkItem,
  PluginWorkItemTone,
} from './my-work-contributions.ts'
export { bindAssistantSession, hasEnterpriseLogin } from './modules/business-forms/source.ts'
export { LocaleScope, useLocaleText, useLocaleId, createLocaleScope,
  type LocaleBindings, type LocaleText } from './shared/locale-context.tsx'
