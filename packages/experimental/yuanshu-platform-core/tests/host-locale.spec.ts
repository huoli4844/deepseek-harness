/** Host 语言偏好切换：技能按 locale.preference 选择英文文件，工具在设置更新后重新注册。 */
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { localizedSkillPath, registerLocalizedTools, skillDescriptionOf, type HostLanguage } from '../src/host-locale.ts'
import { interfaceLanguageDirective, registerInterfaceLanguagePrompt } from '../src/interface-language.ts'
import { TODO_SKILL } from '../src/locale-prompts.ts'
import { registerBusinessSkill } from '../src/plugins/yuanshu-equipment-intake/capability-skill.ts'

const packageRoot = resolve(import.meta.dirname, '..')

interface FakeSkillProvider {
  name: string
  list(): Promise<{ complete: boolean; candidates: readonly { name: string; description: string; locator: string }[] }>
  get(candidate: unknown, options: { signal: AbortSignal }): Promise<{ description: string; content: string }>
}

function fakeLocaleContext(read: () => string) {
  let provider: FakeSkillProvider | undefined
  const ctx = {
    skills: {
      registerProvider: (create: () => FakeSkillProvider) => {
        provider = create()
        return () => { }
      },
    },
    get: (name: string) => name === 'settings'
      ? { describe: () => [{ ns: 'locale', value: { preference: read() } }] }
      : undefined,
  }
  return { ctx, provider: () => provider }
}

describe('Host 语言与随包技能', () => {
  it('英文偏好下读取 SKILL.en.md 及英文描述，切回中文后恢复原技能', async () => {
    let preference = 'en-US'
    const { ctx, provider } = fakeLocaleContext(() => preference)
    const path = resolve(packageRoot, 'skills/yuanshu-todo/SKILL.md')
    registerBusinessSkill(ctx as never, {
      name: 'yuanshu-todo', description: TODO_SKILL.description, path, rank: 585, guidance: TODO_SKILL.guidance,
    })
    const skill = provider()
    expect(skill).toBeDefined()
    const signal = new AbortController().signal
    const english = await skill!.list()
    expect(english.candidates[0]?.description).toBe(TODO_SKILL.description.en)
    const englishBody = await skill!.get(english.candidates[0], { signal })
    expect(englishBody.content).toContain('# To-do organization and reminders')
    expect(englishBody.content).not.toContain('从对话整理待办')
    expect(englishBody.content).toContain(TODO_SKILL.guidance.en)
    preference = 'zh-CN'
    const chinese = await skill!.list()
    expect(chinese.candidates[0]?.description).toBe(TODO_SKILL.description.zh)
    const chineseBody = await skill!.get(chinese.candidates[0], { signal })
    expect(chineseBody.content).toContain('待办整理与提醒')
    expect(chineseBody.content).toContain(TODO_SKILL.guidance.zh)
  })

  it('缺少英文引用的文件回退中文，并从英文 front matter 解析描述', () => {
    const fallback = resolve(packageRoot, 'skills/yuanshu-hr-analysis/references/输出内容定义.md')
    expect(localizedSkillPath('en', fallback)).toBe(fallback)
    const englishSkill = resolve(packageRoot, 'skills/yuanshu-hr-analysis/SKILL.en.md')
    expect(skillDescriptionOf('---\nname: x\ndescription: English description.\n---\nbody')).toBe('English description.')
    expect(localizedSkillPath('zh', englishSkill)).toBe(englishSkill)
  })

  it('界面语言提示跟随设置，要求生成文件与 HTML 默认使用当前界面语言', () => {
    let preference = 'en'
    let text: (() => string) | undefined
    const scope = {
      get: () => ({ describe: () => [{ ns: 'locale', value: { preference } }] }),
      inject: (deps: readonly string[], callback: (inner: unknown) => void) => {
        expect(deps).toEqual(['systemPrompt'])
        callback({
          get: scope.get,
          effect: (fn: () => unknown) => fn(),
          systemPrompt: {
            section: (section: { readonly text: (() => string) }) => {
              text = section.text
              return () => { }
            },
          },
        })
      },
    }
    registerInterfaceLanguagePrompt(scope as never)
    expect(text?.()).toBe(interfaceLanguageDirective('en'))
    expect(text?.()).toContain('lang="en"')
    expect(text?.()).toContain('HTML')
    preference = 'zh-CN'
    expect(text?.()).toBe(interfaceLanguageDirective('zh'))
    expect(text?.()).toContain('lang="zh-CN"')
    expect(text?.()).toContain('生成的文件')
  })

  it('settings/document-updated 的 locale 变更会释放旧工具并按新语言重新注册', () => {
    let preference = 'zh-CN'
    let listener: ((ns: string) => void) | undefined
    let disposeCount = 0
    const registered: HostLanguage[] = []
    const scope = {
      get: () => ({ describe: () => [{ ns: 'locale', value: { preference } }] }),
      effect: (fn: () => unknown) => fn(),
      on: (_name: string, callback: (ns: string) => void) => {
        listener = callback
        return () => { }
      },
    }
    registerLocalizedTools(scope as never, (language) => {
      registered.push(language)
      return [() => { disposeCount += 1 }]
    })
    expect(registered).toEqual(['zh'])
    preference = 'en'
    listener?.('locale')
    expect(registered).toEqual(['zh', 'en'])
    expect(disposeCount).toBe(1)
    listener?.('locale')
    expect(registered).toEqual(['zh', 'en'])
  })
})
