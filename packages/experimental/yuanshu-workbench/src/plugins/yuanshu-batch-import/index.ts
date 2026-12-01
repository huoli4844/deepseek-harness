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
    description: 'Open the A2UI read-only-source Excel/CSV batch import workflow for a backend create target. The human selects a file, reviews editable column mapping and paginated rows, and confirms the batch. This tool never writes business data. Multiple targets require clarification.',
    parameters: { target: { type: 'string', required: true } }, output,
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') throw new Error('A verified main session is required')
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) throw new Error('Invalid session owner')
      return JSON.stringify(await runtime.open(lease, args.target))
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
      return JSON.stringify({ id: view.id, counts: view.counts, total: view.total, running: view.running,
        remaining: view.rows.length, status: view.counts.success === view.total && view.total > 0 ? 'completed' : 'awaiting-human-review' })
    },
  }))
}
