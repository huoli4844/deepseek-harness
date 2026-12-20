/** 主动提醒文案与错误提示的中英文词典：只保存界面与播报文案，不访问网络或组件。 */
import type { LocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 主动提醒插件文案命名空间。 */
export const AVATAR_PROACTIVE_NAMESPACE = 'yuanshu.avatarProactive'

/** 主动提醒的英文文案。 */
export const en = {
  'proactive.error.check': 'Unable to check todos right now. Retrying next round.',
  'proactive.error.identity': 'Unable to verify employee identity. Check your sign-in status.',
  'proactive.error.save': 'Unable to save reminder preferences. Check local storage permissions.',
  'reminder.startupOne': 'You have 1 unfinished todo',
  'reminder.startupMany': 'You have {count} unfinished todos',
  'reminder.withOverdue': '{base}, {overdue} overdue',
  'reminder.withTitle': '{base}. {title}',
  'reminder.overdueOne': '1 overdue todo',
  'reminder.overdueMany': '{count} overdue todos',
  'reminder.soonOne': '1 todo due within 24 hours',
  'reminder.soonMany': '{count} todos due within 24 hours',
  'reminder.addedOne': '1 new todo',
  'reminder.addedMany': '{count} new todos',
} as const

/** 主动提醒对应的中文原文，键集合与英文完全一致。 */
export const zh: Record<keyof typeof en, string> = {
  'proactive.error.check': '暂时无法检查待办，将在下一轮重试',
  'proactive.error.identity': '暂时无法验证员工身份，请检查登录状态',
  'proactive.error.save': '无法保存提醒偏好，请检查本机存储权限',
  'reminder.startupOne': '你有 1 项待办未完成',
  'reminder.startupMany': '你有 {count} 项待办未完成',
  'reminder.withOverdue': '{base}，其中 {overdue} 项已逾期',
  'reminder.withTitle': '{base}。{title}',
  'reminder.overdueOne': '有 1 项待办已逾期',
  'reminder.overdueMany': '有 {count} 项待办已逾期',
  'reminder.soonOne': '有 1 项待办将在 24 小时内到期',
  'reminder.soonMany': '有 {count} 项待办将在 24 小时内到期',
  'reminder.addedOne': '新增 1 项待办',
  'reminder.addedMany': '新增 {count} 项待办',
}

/** 主动提醒文案 key。 */
export type AvatarProactiveLocaleKey = keyof typeof en

const zhEntries = new Map<string, string>(Object.entries(zh))

/**
 * 缺省中文翻译函数：未挂载 locale 作用域的纯函数和测试仍输出既有中文。
 * @param key - 文案键。
 * @param params - 模板参数。
 * @returns 替换占位符后的中文文本。
 */
export const defaultZhText: LocaleText = (key, params) => {
  const template = zhEntries.get(key) ?? key
  if (params === undefined) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match)
}
