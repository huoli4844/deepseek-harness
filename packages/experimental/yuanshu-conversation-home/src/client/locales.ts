/** 新对话建议的中英文文案：只保存界面标签与建议问题，不访问网络、状态或组件。 */
import type { LocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 新对话建议分组标题、按钮标签与提问内容的英文文案。 */
export const en = {
  'home.region': 'New conversation suggestions',
  'group.reminders': 'AI reminders: what you may care about today',
  'group.team': 'Frequently asked by others',
  'suggestion.myWork.label': 'My assistant',
  'suggestion.myWork.prompt': 'I have a new order coming in. How should I handle it, and what is the process?',
  'suggestion.operationsReport.label': 'Overall operations check',
  'suggestion.operationsReport.prompt': 'Help me check the company’s overall operations. Use multiple agents to retrieve data from each area, merge it, and output it as HTML for me.',
  'suggestion.newOrderPlan.label': 'New order production plan',
  'suggestion.newOrderPlan.prompt': 'There is a new order from Beijing Xiaomi for 50,000 sets of automotive hot-gas-formed parts, with an expected delivery in May 2027. Based on the current order schedule, give me the most economical plan. Output it as HTML with plan comparisons.',
  'suggestion.energyReduction.label': 'Energy optimization',
  'suggestion.energyReduction.prompt': 'How can we reduce factory energy consumption by 5%?',
  'suggestion.confirm.label': 'Items awaiting confirmation',
  'suggestion.confirm.prompt': 'Check today’s items that need manual confirmation, and list what I need to handle by urgency.',
  'suggestion.material.label': 'Materials and delivery',
  'suggestion.material.prompt': 'Check whether missing materials or cross-factory handoffs affect delivery. List the evidence and suggested next steps.',
  'suggestion.equipment.label': 'Equipment and scheduling',
  'suggestion.equipment.prompt': 'Check how equipment issues and maintenance plans affect the current production schedule. What needs coordination?',
  'suggestion.crossFactory.label': 'How else can we schedule cross-factory collaboration?',
  'suggestion.crossFactory.prompt': 'How else can we schedule cross-factory collaboration?',
  'suggestion.margin.label': 'What changed in this month’s gross margin?',
  'suggestion.margin.prompt': 'What changed in this month’s gross margin? Explain the reasons based on the available data.',
  'suggestion.risk.label': 'Which batch has the highest quality risk?',
  'suggestion.risk.prompt': 'Which batch has the highest quality risk?',
  'suggestion.approval.label': 'Who approves equipment reassignment?',
  'suggestion.approval.prompt': 'Who approves equipment reassignment?',
}

/** 新对话建议对应的中文原文，键集合与英文完全一致。 */
export const zh: Record<keyof typeof en, string> = {
  'home.region': '新对话建议',
  'group.reminders': 'AI 提醒：你今天可能关心',
  'group.team': '其他人经常咨询的内容',
  'suggestion.myWork.label': '我的助理',
  'suggestion.myWork.prompt': '我现在有一个新的订单进来，我应该如何处理，流程是如何的？',
  'suggestion.operationsReport.label': '整体运行核对',
  'suggestion.operationsReport.prompt': '帮我核对下公司整体的运行情况，使用多智能体方式去检索各板块的数据信息，然后合并进行整合，输出为 html 给我。',
  'suggestion.newOrderPlan.label': '新订单排产方案',
  'suggestion.newOrderPlan.prompt': '现在有一个新的订单，客户是北京小米。单位数量为 50000 套，提供汽车热气胀零部件，预计交付时间为 2027年5月份，你根据现有订单排期情况，给我一个最经济的方案。输出格式为 html，并且需要有方案对比。',
  'suggestion.energyReduction.label': '能源优化',
  'suggestion.energyReduction.prompt': '如何将工厂能耗降低 5%？',
  'suggestion.confirm.label': '待确认事项',
  'suggestion.confirm.prompt': '帮我核对今天待人工确认的事项，按紧急程度列出需要我处理的内容。',
  'suggestion.material.label': '物料与交付',
  'suggestion.material.prompt': '检查当前缺料或跨厂交接是否影响交付，列出依据和建议下一步。',
  'suggestion.equipment.label': '设备与排产',
  'suggestion.equipment.prompt': '检查设备异常和检修安排对当前排产的影响，有哪些需要协调的事项？',
  'suggestion.crossFactory.label': '跨厂协同还能怎么排？',
  'suggestion.crossFactory.prompt': '跨厂协同还能怎么排？',
  'suggestion.margin.label': '本月毛利有哪些变化？',
  'suggestion.margin.prompt': '本月毛利有哪些变化？请根据已有数据说明原因。',
  'suggestion.risk.label': '哪批货的质量风险最高？',
  'suggestion.risk.prompt': '哪批货的质量风险最高？',
  'suggestion.approval.label': '设备改派要谁批？',
  'suggestion.approval.prompt': '设备改派要谁批？',
}

const zhEntries = new Map<string, string>(Object.entries(zh))

/**
 * 缺省中文翻译函数：未挂载 locale 作用域的测试与回退调用保持既有中文。
 * @param key - 中文文案键。
 * @param params - 模板参数。
 * @returns 替换占位符后的中文文本。
 */
export const defaultZhText: LocaleText = (key, params) => {
  const template = zhEntries.get(key) ?? key
  if (params === undefined) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match)
}
