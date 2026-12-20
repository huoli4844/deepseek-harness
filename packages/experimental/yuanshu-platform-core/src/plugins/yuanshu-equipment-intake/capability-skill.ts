/** 注册业务记录办理技能。宿主注入工具绑定，随包技能仅描述员工流程。 */
import type { Context } from '@deepseek-ai/cordis'
import { readFile } from 'node:fs/promises'
import { hostLanguage, localized, localizedSkillPath, skillDescriptionOf, type HostLanguage, type LocalizedText } from '../../host-locale.ts'
import { RECORD_CAPABILITIES_SKILL, RECORD_CREATE_SKILL, RECORD_DELETE_SKILL, RECORD_EDIT_SKILL } from '../../locale-prompts.ts'

interface BundledSkill {
  readonly name: string
  readonly description: LocalizedText
  readonly path: string
  readonly rank: number
  readonly guidance: LocalizedText
  /** 随入口技能自动加载的配套流程，仍只包含员工可读的业务指引。 */
  readonly supportingFiles?: readonly string[]
}

/** 英文技能缺少显式英文描述时，从实际读取的英文 Markdown 头部解析。 */
function descriptionFor(language: HostLanguage, value: LocalizedText, markdown: string): string {
  if (typeof value === 'string') return language === 'en' ? skillDescriptionOf(markdown) ?? value : value
  return localized(language, value.zh, value.en)
}

/** 注册随包技能，宿主可补充调用指引；每次 list/get 按当前 Host 语言选择英文或中文技能文件。 */
export function registerBusinessSkill(ctx: Context, skill: BundledSkill): void {
  const { name, path, rank } = skill
  ctx.skills.registerProvider(() => ({
    name,
    async list() {
      const language = hostLanguage(ctx)
      const raw = await readFile(localizedSkillPath(language, path), 'utf8')
      const description = descriptionFor(language, skill.description, raw)
      return { complete: true, candidates: [{ name, description, provider: name, source: 'bundled',
        rank, locator: path, invocation: { userInvocable: true, modelInvocable: true } }] }
    },
    async get(candidate, options) {
      const language = hostLanguage(ctx)
      const files = [path, ...(skill.supportingFiles ?? [])].map(file => localizedSkillPath(language, file))
      const documents = await Promise.all(files.map(file => readFile(file, { encoding: 'utf8', signal: options.signal })))
      const { rank: _rank, locator: _locator, ...summary } = candidate
      const description = descriptionFor(language, skill.description, documents[0] ?? '')
      const guidance = typeof skill.guidance === 'string' ? skill.guidance : localized(language, skill.guidance.zh, skill.guidance.en)
      return { ...summary, description, content: documents.map(raw => raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, ''))
        .join('\n\n') + '\n\n' + guidance }
    },
  }))
}

/** 注册新增、编辑、删除及能力查询技能；未接入的写入动作只报告缺口。 */
export function registerBusinessRecordSkills(ctx: Context, skills: {
  readonly create: string
  readonly edit: string
  readonly delete: string
  readonly capabilities: string
}): void {
  registerBusinessSkill(ctx, {
    name: 'yuanshu-business-record-create',
    description: RECORD_CREATE_SKILL.description,
    path: skills.create, rank: 580,
    guidance: RECORD_CREATE_SKILL.guidance,
  })
  registerBusinessSkill(ctx, {
    name: 'yuanshu-business-record-edit',
    description: RECORD_EDIT_SKILL.description,
    path: skills.edit, rank: 580,
    guidance: RECORD_EDIT_SKILL.guidance,
  })
  registerBusinessSkill(ctx, {
    name: 'yuanshu-business-record-delete',
    description: RECORD_DELETE_SKILL.description,
    path: skills.delete, rank: 580,
    guidance: RECORD_DELETE_SKILL.guidance,
  })
  registerBusinessSkill(ctx, {
    name: 'yuanshu-business-capabilities',
    description: RECORD_CAPABILITIES_SKILL.description,
    path: skills.capabilities, rank: 580, guidance: RECORD_CAPABILITIES_SKILL.guidance,
  })
}
