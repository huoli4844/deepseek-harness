/** 审阅实际随包技能文件，防止技术契约或后台连接逻辑进入员工技能发布目录。 */
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { field } from '../src/business-forms/model.ts'
import { Context } from '@deepseek-ai/cordis'
import Skills from '@deepseek-ai/dsh-skill'
import { registerWorkReportSkill } from '../src/daily-report-runtime.ts'
import { registerBusinessRecordSkills } from '../src/plugins/yuanshu-equipment-intake/capability-skill.ts'
import { registerPersonalPageSkills } from '../src/personal-pages/skills.ts'

const packageRoot = resolve(import.meta.dirname, '..')

it('个人页创建自动加载配套美化技能，两者可发现并随插件卸载', async () => {
  const ctx = new Context()
  try {
    await ctx.plugin(Skills)
    const design = resolve(packageRoot, 'skills/yuanshu-page-design/SKILL.md')
    const owner = ctx.plugin({ inject: ['skills'], apply(scope: Context) {
      registerPersonalPageSkills(scope, {
        create: resolve(packageRoot, 'skills/yuanshu-custom-page-create/SKILL.md'), design,
      })
    } })
    await owner.await()
    const names = (await ctx.skills.list()).map(item => item.name)
    expect(names).toContain('yuanshu-custom-page-create')
    expect(names).toContain('yuanshu-page-design')
    const designBody = (await readFile(design, 'utf8')).replace(/^---\n[\s\S]*?\n---\n/u, '')
    for (const name of ['yuanshu-custom-page-create', 'yuanshu-page-design']) {
      const loaded = await ctx.skills.get(name)
      expect(loaded?.content).toContain(designBody)
      expect(loaded?.invocation.modelInvocable).toBe(true)
      expect(loaded?.invocation.userInvocable).toBe(true)
    }
    await owner.dispose()
    expect(await ctx.skills.get('yuanshu-page-design')).toBeUndefined()
    expect(await ctx.skills.get('yuanshu-custom-page-create')).toBeUndefined()
  } finally { await ctx.fiber.dispose() }
})

async function files(directory: string): Promise<readonly string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(entries.map(entry => entry.isDirectory()
    ? files(resolve(directory, entry.name)) : Promise.resolve([resolve(directory, entry.name)])))
  return nested.flat()
}

it('发布目录包含统一工作报告技能，技能仅描述员工业务流程，不带接口和内部工具细节', async () => {
  const root = resolve(packageRoot, 'skills')
  const resources = await files(root)
  const skill = await readFile(resolve(root, 'yuanshu-work-report/SKILL.md'), 'utf8')
  expect(skill).toMatch(/^---\nname: yuanshu-work-report\ndescription: /u)
  const create = await readFile(resolve(root, 'yuanshu-business-record-create/SKILL.md'), 'utf8')
  expect(create).toMatch(/^---\nname: yuanshu-business-record-create\ndescription: /u)
  for (const action of ['edit', 'delete']) {
    const skill = await readFile(resolve(root, `yuanshu-business-record-${action}/SKILL.md`), 'utf8')
    expect(skill).toMatch(new RegExp(`^---\\nname: yuanshu-business-record-${action}\\ndescription: `, 'u'))
  }
  for (const path of resources) {
    // 双语配对记录是仓库级文档机制产物，不属于技能发布内容。
    if (path.endsWith('.i18n.yaml')) continue
    expect(path).toMatch(/\.md$/u)
    if (path.endsWith('/AGENTS.md')) continue
    const content = await readFile(path, 'utf8')
    const technical = /https?:\/\/|\/api\/|work_evidence_|work_records_|completed_work|session_id|tsk_daily_|Bearer\s|fetch\(|curl\s/u
    expect(content, path).not.toMatch(technical)
    expect(content, path).not.toContain('business_find_create_target')
  }
  const manifest: unknown = JSON.parse(await readFile(resolve(packageRoot, 'package.json'), 'utf8'))
  expect(field(manifest, 'files')).toContain('skills')
}, 20000)

it('宿主发现新增、编辑、删除和能力查询技能，编辑删除须打开人工确认界面', async () => {
  const ctx = new Context()
  try {
    await ctx.plugin(Skills)
    const owner = ctx.plugin({ inject: ['skills'], apply(scope: Context) {
      registerBusinessRecordSkills(scope, {
        create: resolve(packageRoot, 'skills/yuanshu-business-record-create/SKILL.md'),
        edit: resolve(packageRoot, 'skills/yuanshu-business-record-edit/SKILL.md'),
        delete: resolve(packageRoot, 'skills/yuanshu-business-record-delete/SKILL.md'),
        capabilities: resolve(packageRoot, 'skills/yuanshu-business-capabilities/SKILL.md'),
      })
    } })
    await owner.await()
    const name = 'yuanshu-business-capabilities'
    expect((await ctx.skills.list()).map(item => item.name)).toContain(name)
    const loaded = await ctx.skills.get(name)
    expect(loaded?.content).toContain('business_find_create_target')
    expect(loaded?.content).toContain('能力查询只报告结果')
    expect((await ctx.skills.get('yuanshu-business-record-create'))?.content).toContain('business_find_create_target')
    expect((await ctx.skills.get('yuanshu-business-record-edit'))?.content).toContain('点击“确认修改/保存”按钮')
    expect((await ctx.skills.get('yuanshu-business-record-delete'))?.content).toContain('business_open_record_change')
    await owner.dispose()
    expect(await ctx.skills.get(name)).toBeUndefined()
  } finally { await ctx.fiber.dispose() }
})

it('实际技能注册表能发现与加载随包业务技能，插件卸载后不再提供', async () => {
  const ctx = new Context()
  try {
    await ctx.plugin(Skills)
    const owner = ctx.plugin({ inject: ['skills'], apply(scope: Context) {
      registerWorkReportSkill(scope, resolve(packageRoot, 'skills/yuanshu-work-report/SKILL.md'))
    },
    })
    await owner.await()
    expect((await ctx.skills.list()).map(item => item.name)).toContain('yuanshu-work-report')
    const loaded = await ctx.skills.get('yuanshu-work-report')
    expect(loaded?.content).toContain('由本人在复核表单中保存、确认提交或取消')
    expect(loaded?.content).toContain('新建个人日报只查询今天的日报，新建周报只查询本自然周的周报')
    expect(loaded?.content).toContain('已保存草稿，尚未提交')
    expect((await ctx.skills.list()).map(item => item.name)).not.toContain('weekly-report')
    const packaged = await readFile(resolve(packageRoot, 'skills/yuanshu-work-report/SKILL.md'), 'utf8')
    expect(packaged).not.toContain('work_records_')
    await owner.dispose()
    expect((await ctx.skills.list()).map(item => item.name)).not.toContain('yuanshu-work-report')
  } finally { await ctx.fiber.dispose() }
})
