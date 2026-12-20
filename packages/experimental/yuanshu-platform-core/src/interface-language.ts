/** 界面语言提示节：按 locale.preference 要求模型默认以当前界面语言生成文件与 HTML 页面。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { hostLanguage, localized, type HostLanguage } from './host-locale.ts'

/**
 * 生成界面语言指令正文：生成文件默认跟随界面语言，员工明确指定的语言优先。
 * @param language - 当前 Host 语言。
 * @returns 中文或英文的模型指令。
 */
export function interfaceLanguageDirective(language: HostLanguage): string {
  return localized(language,
    '界面语言偏好：当前界面语言为简体中文。除非员工明确指定其他语言，生成的文件（包括 HTML 页面、文档、报告、导出结果和脚本输出内容）默认使用简体中文，包括 HTML 的标题、正文与界面标签，并在根元素设置 lang="zh-CN"；对话回复遵循员工使用的语言。员工明确指定的语言优先。',
    'Interface language preference: the current interface language is English. Unless the employee explicitly specifies another language, generated files (including HTML pages, documents, reports, exports, and script output content) default to English, including HTML titles, body text, and UI labels, with lang="en" set on the root element; chat replies follow the employee\'s language. An explicit language requested by the employee takes precedence.')
}

/**
 * 向系统提示注册界面语言提示节；每次模型请求实时读取语言偏好。
 * @param ctx - 插件上下文。
 */
export function registerInterfaceLanguagePrompt(ctx: Context): void {
  ctx.inject(['systemPrompt'], (scope) => {
    scope.effect(() => scope.systemPrompt.section({
      name: 'yuanshu:interface-language',
      order: 90,
      interpolate: false,
      text: () => interfaceLanguageDirective(hostLanguage(scope)),
    }), 'yuanshu: interface language prompt')
  })
}
