/** 航宇开场问题源；仅提供场景建议，不冒充真实提醒或团队咨询统计。 */
import type { SuggestionGroup } from './model.ts'

/** 当前随包建议；后续授权数据源在本层接入。 */
export function readSuggestions(): readonly SuggestionGroup[] {
  return [
    { id: 'common', items: [
      { id: 'my-work', label: '我的助理', prompt: '我现在有一个新的订单进来，我应该如何处理，流程是如何的？' },
      { id: 'operations-report', label: '整体运行核对', prompt: '帮我核对下公司整体的运行情况，使用多智能体方式去检索各板块的数据信息，然后合并进行整合，输出为 html 给我。' },
      { id: 'new-order-plan', label: '新订单排产方案', prompt: '现在有一个新的订单，客户是北京小米。单位数量为 50000 套，提供汽车热气胀零部件，预计交付时间为 2027年5月份，你根据现有订单排期情况，给我一个最经济的方案。输出格式为 html，并且需要有方案对比。' },
      { id: 'energy-reduction', label: '能源优化', prompt: '如何将工厂能耗降低 5%？' },
    ] },
    { id: 'reminders', title: 'AI 提醒：你今天可能关心', items: [
      { id: 'confirm', label: '待确认事项', prompt: '帮我核对今天待人工确认的事项，按紧急程度列出需要我处理的内容。' },
      { id: 'material', label: '物料与交付', prompt: '检查当前缺料或跨厂交接是否影响交付，列出依据和建议下一步。' },
      { id: 'equipment', label: '设备与排产', prompt: '检查设备异常和检修安排对当前排产的影响，有哪些需要协调的事项？' },
    ] },
    { id: 'team', title: '其他人经常咨询的内容', items: [
      { id: 'cross-factory', label: '跨厂协同还能怎么排？', prompt: '跨厂协同还能怎么排？' },
      { id: 'margin', label: '本月毛利有哪些变化？', prompt: '本月毛利有哪些变化？请根据已有数据说明原因。' },
      { id: 'risk', label: '哪批货的质量风险最高？', prompt: '哪批货的质量风险最高？' },
      { id: 'approval', label: '设备改派要谁批？', prompt: '设备改派要谁批？' },
    ] },
  ]
}
