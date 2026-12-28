import { materialCenterEn, materialCenterZh } from '../../modules/material-center/material-center-locales.ts'
import { financeEn, financeZh } from '../../modules/finance-center/finance-locales.ts'
import { humanCenterEn, humanCenterZh } from '../../modules/human-center/human-center-locales.ts'
import { qualityEn, qualityZh } from '../../modules/quality-center/quality-locales.ts'
import { batchImportEn, batchImportZh } from '../../modules/batch-import/batch-import-locales.ts'
import { projectDocumentEn, projectDocumentZh } from '../../modules/project-document/project-document-locales.ts'
/** Typed workbench copy; Chinese and English share one key set. */
/** 文案按模块拆分：本文件只聚合各模块 locale 文件，不再存放内联键。 */
import { identityEn, identityZh } from '../../identity/identity-locales.ts'
import { liveEn, liveZh } from './live-locales.ts'
import { shellEn, shellZh } from './shell-locales.ts'
import { chartEn, chartZh } from './chart-locales.ts'
import { calendarEn, calendarZh } from '../../modules/calendar/calendar-locales.ts'
import { assistantEn, assistantZh } from './assistant-locales.ts'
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

import { personalPagesEn, personalPagesZh } from '../../modules/personal-pages/personal-pages-locales.ts'
import { todosEn, todosZh } from '../../modules/todos/todos-locales.ts'
import { platformHomeCardsEn, platformHomeCardsZh } from '../../modules/platform-home/platform-home-locales.ts'
import { projectDetailEn, projectDetailZh } from '../../modules/platform-home/project-detail-locales.ts'

/** English workbench labels and shared chart vocabulary. */
export const en = {
  ...qualityEn,
  ...materialCenterEn,
  ...financeEn,
  ...humanCenterEn,
  ...batchImportEn,
  ...projectDocumentEn,
  ...todosEn,
  ...personalPagesEn,
  ...platformHomeCardsEn,
  ...projectDetailEn,
  ...businessFormsEn,
  ...liveEn,
  ...shellEn,
  ...chartEn,
  ...calendarEn,
  ...assistantEn,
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
  ...identityEn,
} as const

/** Chinese copy; the key set mirrors `en` exactly. */
export const zh: Record<keyof typeof en, string> = {
  ...qualityZh,
  ...materialCenterZh,
  ...financeZh,
  ...humanCenterZh,
  ...batchImportZh,
  ...projectDocumentZh,
  ...todosZh,
  ...personalPagesZh,
  ...platformHomeCardsZh,
  ...projectDetailZh,
  ...businessFormsZh,
  ...liveZh,
  ...shellZh,
  ...chartZh,
  ...calendarZh,
  ...assistantZh,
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
  ...identityZh,
}

/** Localized label workbench keys. */
export type WorkbenchKey = keyof typeof en
