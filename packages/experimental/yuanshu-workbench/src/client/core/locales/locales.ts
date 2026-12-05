import { materialCenterEn, materialCenterZh } from '../../modules/material-center/material-center-locales.ts'
import { financeEn, financeZh } from '../../modules/finance-center/finance-locales.ts'
import { humanCenterEn, humanCenterZh } from '../../modules/human-center/human-center-locales.ts'
import { qualityEn, qualityZh } from '../../modules/quality-center/quality-locales.ts'
import { purchaseBoardEn, purchaseBoardZh } from '../../modules/procurement-center/dashboard-locales.ts'
import { procurementEn, procurementZh } from '../../modules/procurement-center/procurement-locales.ts'
import { consoleSsoEn, consoleSsoZh } from '../../modules/console-sso/console-sso-locales.ts'
import { batchImportEn, batchImportZh } from '../../modules/batch-import/batch-import-locales.ts'
import { projectDocumentEn, projectDocumentZh } from '../../modules/project-document/project-document-locales.ts'
/** Typed workbench copy; Chinese and English share one key set. */
/** 文案按模块拆分：本文件只聚合各模块 locale 文件，不再存放内联键。 */
import { dashboardEn, dashboardZh } from '../../modules/dashboard/dashboard-locales.ts'
import { methodologyEn, methodologyZh } from './methodology-locales.ts'
import { positionOperationsEn, positionOperationsZh } from '../../modules/position-ops/position-operation-locales.ts'
import { workHomeEn, workHomeZh } from '../../modules/work-home/work-home-locales.ts'
import { changeDemoEn, changeDemoZh } from '../../modules/project-ops/change-demo-locales.ts'
import { milestoneEn, milestoneZh } from '../../modules/milestone-risk/milestone-risk-locales.ts'
import { operatorEn, operatorZh } from '../../operator/operator-locales.ts'
import { identityEn, identityZh } from '../../identity/identity-locales.ts'
import { liveEn, liveZh } from './live-locales.ts'
import { shellEn, shellZh } from './shell-locales.ts'
import { agentSettingsEn, agentSettingsZh } from './agent-settings-locales.ts'
import { chartEn, chartZh } from './chart-locales.ts'
import { roleContentEn, roleContentZh } from './role-content-locales.ts'
import { taskWorkEn, taskWorkZh } from '../../modules/task-work/task-work-locales.ts'
import { calendarEn, calendarZh } from '../../modules/calendar/calendar-locales.ts'
import { groupsEn, groupsZh } from '../../modules/groups/groups-locales.ts'
import { assistantEn, assistantZh } from './assistant-locales.ts'
import { notificationsEn, notificationsZh } from '../../modules/notifications/notifications-locales.ts'
import { methodsEn, methodsZh } from './methods-locales.ts'
import { filesEn, filesZh } from '../../modules/files/files-locales.ts'
import { prioritiesEn, prioritiesZh } from '../../modules/priorities/priorities-locales.ts'
import { projectOpsEn, projectOpsZh } from '../../modules/project-ops/project-ops-locales.ts'
import { projectSopEn, projectSopZh } from '../../modules/project-sop/project-sop-locales.ts'
import { managementEn, managementZh } from './management-locales.ts'
import { customerResourcesEn, customerResourcesZh } from '../../modules/business-modules/customer-resources-locales.ts'
import { recordListEn, recordListZh } from '../../modules/business-modules/record-list-locales.ts'
import { equipmentEn, equipmentZh } from '../../modules/business-modules/equipment-locales.ts'
import { contractEn, contractZh } from '../../modules/business-modules/contract-locales.ts'
import { projectIntakeEn, projectIntakeZh } from '../../modules/business-modules/project-intake-locales.ts'
import { registrationEn, registrationZh } from '../../modules/business-modules/project-registration-locales.ts'
import { weeklyItemsEn, weeklyItemsZh } from '../../modules/business-modules/weekly-items-locales.ts'
import { organizationEn, organizationZh } from '../../modules/business-modules/organization-locales.ts'
import { meetingEn, meetingZh } from '../../modules/business-modules/meeting-locales.ts'
import { businessFormsEn, businessFormsZh } from '../../modules/business-forms/business-forms-locales.ts'
import { procurementChainEn, procurementChainZh } from '../../modules/procurement-chain/procurement-chain-locales.ts'

import { personalPagesEn, personalPagesZh } from '../../modules/personal-pages/personal-pages-locales.ts'
import { todosEn, todosZh } from '../../modules/todos/todos-locales.ts'
import { platformHomeCardsEn, platformHomeCardsZh } from '../../modules/platform-home/platform-home-locales.ts'
import { projectDetailEn, projectDetailZh } from '../../modules/platform-home/project-detail-locales.ts'
import { aiAssistantEn, aiAssistantZh } from '../../modules/ai-assistant/ai-assistant-locales.ts'
import { headerMetricsEn, headerMetricsZh } from '../../modules/header-metrics/header-metrics-locales.ts'
import { businessAnalysisEn, businessAnalysisZh } from '../../modules/business-analysis/business-analysis-locales.ts'
import { feedbackEn, feedbackZh } from '../../modules/feedback/feedback-locales.ts'

/** English workbench labels and shared chart vocabulary. */
export const en = {
  ...procurementEn,
  ...qualityEn,
  ...materialCenterEn,
  ...financeEn,
  ...humanCenterEn,
  ...purchaseBoardEn,
  ...consoleSsoEn,
  ...batchImportEn,
  ...projectDocumentEn,
  ...feedbackEn,
  ...headerMetricsEn,
  ...businessAnalysisEn,
  ...todosEn,
  ...personalPagesEn,
  ...platformHomeCardsEn,
  ...projectDetailEn,
  ...aiAssistantEn,
  ...businessFormsEn,
  ...procurementChainEn,
  ...liveEn,
  ...shellEn,
  ...agentSettingsEn,
  ...chartEn,
  ...roleContentEn,
  ...taskWorkEn,
  ...calendarEn,
  ...groupsEn,
  ...assistantEn,
  ...notificationsEn,
  ...methodsEn,
  ...filesEn,
  ...prioritiesEn,
  ...projectOpsEn,
  ...projectSopEn,
  ...managementEn,
  ...customerResourcesEn,
  ...recordListEn,
  ...equipmentEn,
  ...contractEn,
  ...projectIntakeEn,
  ...registrationEn,
  ...weeklyItemsEn,
  ...organizationEn,
  ...meetingEn,
  ...dashboardEn,
  ...methodologyEn,
  ...positionOperationsEn,
  ...workHomeEn,
  ...changeDemoEn,
  ...milestoneEn,
  ...operatorEn,
  ...identityEn,
} as const

/** Chinese copy; the key set mirrors `en` exactly. */
export const zh: Record<keyof typeof en, string> = {
  ...procurementZh,
  ...qualityZh,
  ...materialCenterZh,
  ...financeZh,
  ...humanCenterZh,
  ...purchaseBoardZh,
  ...consoleSsoZh,
  ...batchImportZh,
  ...projectDocumentZh,
  ...feedbackZh,
  ...headerMetricsZh,
  ...businessAnalysisZh,
  ...todosZh,
  ...personalPagesZh,
  ...platformHomeCardsZh,
  ...projectDetailZh,
  ...aiAssistantZh,
  ...businessFormsZh,
  ...procurementChainZh,
  ...liveZh,
  ...shellZh,
  ...agentSettingsZh,
  ...chartZh,
  ...roleContentZh,
  ...taskWorkZh,
  ...calendarZh,
  ...groupsZh,
  ...assistantZh,
  ...notificationsZh,
  ...methodsZh,
  ...filesZh,
  ...prioritiesZh,
  ...projectOpsZh,
  ...projectSopZh,
  ...managementZh,
  ...customerResourcesZh,
  ...recordListZh,
  ...equipmentZh,
  ...contractZh,
  ...projectIntakeZh,
  ...registrationZh,
  ...weeklyItemsZh,
  ...organizationZh,
  ...meetingZh,
  ...dashboardZh,
  ...methodologyZh,
  ...positionOperationsZh,
  ...workHomeZh,
  ...changeDemoZh,
  ...milestoneZh,
  ...operatorZh,
  ...identityZh,
}

/** Localized label keys used by demonstration fixtures. */
export type WorkbenchKey = keyof typeof en
