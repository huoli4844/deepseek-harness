/** 批量导入插件入口；只注册模型准备工具，真实执行由受控 A2UI 人工路由完成。 */
import type { Context } from '@deepseek-ai/cordis'
import { registerImportMappingTools } from './mapping-tools.ts'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { EmployeeAccessStore } from '../../employee-access.ts'
import type { createSwaggerLookup } from '../yuanshu-equipment-intake/swagger-create-catalog.ts'
import { BatchImports } from './runtime.ts'
import { registerImportRoutes } from './routes.ts'
import { TodoStore } from '../../todos/store.ts'

/** 复用登录后已刷新的能力目录；不重复获取 MCP 能力，不注册模型批量提交动作。 */
export function registerBatchImports(ctx: Context, forms: BusinessForms, lookup: ReturnType<typeof createSwaggerLookup>,
  api: string, access?: EmployeeAccessStore): void {
  const runtime = new BatchImports(forms, lookup, api, access)
  registerImportMappingTools(ctx, runtime)
  const todos = new TodoStore()
  registerImportRoutes(ctx, runtime, async (job) => {
    const remaining = job.view.rows.filter(row => row.state === 'failed' || row.state === 'uncertain').length
    await todos.add({ title: '批量导入任务待处理', dueAt: null,
      note: `任务 ${job.view.id}；待处理 ${remaining} 条。请使用原账号在对话中要求继续该任务，核对失败行后再确认导入。` })
  })
  ctx.effect(() => () => { runtime.dispose() }, 'batch-import: dispose')
  const output = { schema: { type: 'string' as const }, render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }] }
  ctx.tools.register(defineTool({
    name: 'business_open_batch_import',
    description: 'Open a read-only spreadsheet analysis draft with no target, or an import workflow for explicit targets. Upload the file, inspect the breakdown and have the human select business objects and order in A2UI. For project deletion lists, including export and re-selection, open business_open_record_change instead. This tool never writes business data.',
    parameters: { target: { type: 'string' }, targets: { type: 'array', items: { type: 'string' } } }, output,
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') throw new Error('A verified main session is required')
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error('Invalid session owner')
      return JSON.stringify(await runtime.openTargets(lease, args.targets?.length ? args.targets : args.target ? [args.target] : []))
    },
  }))
  ctx.tools.register(defineTool({
    name: 'business_batch_import_analyze',
    description: 'Read the uploaded spreadsheet breakdown preview. Returns authorized candidate business objects, worksheet/header locations, matched and missing required fields. Read-only: verify relationships and existing records with authorized MCP and backend read capabilities before proposing an order. A candidate is not proof that its business meaning or prerequisites are correct.',
    parameters: { id: { type: 'string', required: true } }, output,
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') throw new Error('A verified main session is required')
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error('Invalid session owner')
      const job = await runtime.get(lease, args.id)
      await runtime.authorize(lease, job.action)
      return JSON.stringify({ id: job.view.id, fileName: job.view.fileName,
        sheets: job.sheets.map(sheet => ({ name: sheet.name, rows: sheet.rows.length,
          merges: sheet.merges?.length ?? 0, formulas: sheet.formulaCells?.length ?? 0,
          headerPreview: sheet.rows.slice(0, 3).map(row => row.filter(Boolean).slice(0, 40).map(value => value.slice(0, 80))) })),
        candidates: job.view.plan ?? [],
        next: 'Check actual business meaning, existing related records, permissions and missing required data; ask the human to select targets and order in A2UI.' })
    },
  }))
  ctx.tools.register(defineTool({
    name: 'business_batch_import_status',
    description: 'Read actual per-task import counts and remaining row status, or reopen a cached task owned by this account. Never infer success from the number of requests. Does not submit rows or change source files.',
    parameters: { id: { type: 'string', required: true }, resume: { type: 'boolean' } }, output,
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') throw new Error('A verified main session is required')
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error('Invalid session owner')
      const view = args.resume ? await runtime.resume(lease, args.id) : runtime.view(await runtime.get(lease, args.id))
      const completed = view.steps?.every(step => step.selected > 0 && step.success === step.selected)
        ?? (view.counts.success === view.selected && (view.selected ?? 0) > 0)
      return JSON.stringify({ id: view.id, counts: view.counts, total: view.total, running: view.running,
        steps: view.steps, activeStep: view.activeStep,
        remaining: view.rows.filter(row => row.included !== false).length,
        status: completed ? 'completed' : 'awaiting-human-review' })
    },
  }))
}
