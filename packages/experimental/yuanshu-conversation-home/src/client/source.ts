/** 航宇开场问题源；仅提供场景建议，不冒充真实提醒或团队咨询统计。 */
import type { LocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { defaultZhText } from './locales.ts'
import type { SuggestionGroup } from './model.ts'

/**
 * 当前随包建议；后续授权数据源在本层接入。
 * @param t - 当前语言的翻译函数，标签与提问内容随语言切换。
 * @returns 三组可点击的开场建议。
 */
export function readSuggestions(t: LocaleText = defaultZhText): readonly SuggestionGroup[] {
  return [
    { id: 'common', items: [
      { id: 'my-work', label: t('suggestion.myWork.label'), prompt: t('suggestion.myWork.prompt') },
      { id: 'operations-report', label: t('suggestion.operationsReport.label'), prompt: t('suggestion.operationsReport.prompt') },
      { id: 'new-order-plan', label: t('suggestion.newOrderPlan.label'), prompt: t('suggestion.newOrderPlan.prompt') },
      { id: 'energy-reduction', label: t('suggestion.energyReduction.label'), prompt: t('suggestion.energyReduction.prompt') },
    ] },
    { id: 'reminders', title: t('group.reminders'), items: [
      { id: 'confirm', label: t('suggestion.confirm.label'), prompt: t('suggestion.confirm.prompt') },
      { id: 'material', label: t('suggestion.material.label'), prompt: t('suggestion.material.prompt') },
      { id: 'equipment', label: t('suggestion.equipment.label'), prompt: t('suggestion.equipment.prompt') },
    ] },
    { id: 'team', title: t('group.team'), items: [
      { id: 'cross-factory', label: t('suggestion.crossFactory.label'), prompt: t('suggestion.crossFactory.prompt') },
      { id: 'margin', label: t('suggestion.margin.label'), prompt: t('suggestion.margin.prompt') },
      { id: 'risk', label: t('suggestion.risk.label'), prompt: t('suggestion.risk.prompt') },
      { id: 'approval', label: t('suggestion.approval.label'), prompt: t('suggestion.approval.prompt') },
    ] },
  ]
}
