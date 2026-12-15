/** 航宇开场问题源；仅提供场景建议，不冒充真实提醒或团队咨询统计。 */
import type { SuggestionGroup } from './model.ts'

/** 当前随包建议；后续授权数据源在本层接入。 */
export function readSuggestions(): readonly SuggestionGroup[] {
  return [
    { id: 'common', title: '常问的', note: '场景建议，尚未接入个人提问频次', items: [
      { id: 'my-work', label: '我的助理', prompt: '帮我看看今天有哪些需要我确认的事。' },
      { id: 'delivery', label: '经营与交付', prompt: '汽车事业部今年的经营和交付情况怎么样？' },
      { id: 'capacity', label: '产能与排产', prompt: '六安热处理阻塞对交付影响多大？' },
      { id: 'quality', label: '质量与返修', prompt: '四个厂的质量和返修情况如何？' },
    ] },
    { id: 'reminders', title: 'AI 提醒：你今天可能关心', note: '建议核对方向，尚未接入实时提醒', items: [
      { id: 'confirm', label: '待确认事项', prompt: '帮我核对今天待人工确认的事项，按紧急程度列出需要我处理的内容。' },
      { id: 'material', label: '物料与交付', prompt: '检查当前缺料或跨厂交接是否影响交付，列出依据和建议下一步。' },
      { id: 'equipment', label: '设备与排产', prompt: '检查设备异常和检修安排对当前排产的影响，有哪些需要协调的事项？' },
    ] },
    { id: 'team', title: '其他人经常咨询的内容', note: '示例话题，尚未接入团队咨询统计', items: [
      { id: 'cross-factory', label: '跨厂协同还能怎么排？', prompt: '跨厂协同还能怎么排？' },
      { id: 'margin', label: '本月毛利有哪些变化？', prompt: '本月毛利有哪些变化？请根据已有数据说明原因。' },
      { id: 'risk', label: '哪批货的质量风险最高？', prompt: '哪批货的质量风险最高？' },
      { id: 'approval', label: '设备改派要谁批？', prompt: '设备改派要谁批？' },
    ] },
  ]
}
