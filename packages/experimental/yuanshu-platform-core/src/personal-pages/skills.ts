/** 注册个人页创建与美化技能；创建入口自动加载配套设计流程，不读取业务数据或生成任意样式代码。 */
import type { Context } from '@deepseek-ai/cordis'
import { registerBusinessSkill } from '../plugins/yuanshu-equipment-intake/capability-skill.ts'
import { CUSTOM_PAGE_SKILL, PAGE_DESIGN_SKILL } from '../locale-prompts.ts'

/** 两个入口共享同一随包设计流程，按宿主技能注册生命周期卸载。 */
export function registerPersonalPageSkills(ctx: Context, paths: { readonly create: string; readonly design: string }): void {
  registerBusinessSkill(ctx, {
    name: 'yuanshu-custom-page-create',
    description: CUSTOM_PAGE_SKILL.description,
    path: paths.create, supportingFiles: [paths.design], rank: 580, guidance: CUSTOM_PAGE_SKILL.guidance,
  })
  registerBusinessSkill(ctx, {
    name: 'yuanshu-page-design',
    description: PAGE_DESIGN_SKILL.description,
    path: paths.design, rank: 579, guidance: PAGE_DESIGN_SKILL.guidance,
  })
}
