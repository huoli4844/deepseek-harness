/** 业务处置流程事件工具：只把结构化的业务步骤交给前端可视化，不写业务数据。 */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'

const EVENTS = ['start', 'task', 'decision', 'subflow', 'confirmation', 'conclusion', 'route', 'end'] as const
const STATUSES = ['pending', 'running', 'done', 'waiting', 'error'] as const

/** 注册一条流程事件；模型每完成一个业务步骤调用一次。 */
export function registerHangyuProcessTool(ctx: Context): void {
  ctx.inject(['tools'], (scope) => {
    scope.tools.register(defineTool({
      name: 'hangyu_business_process',
      description: '把当前异常处置中的一步写入航宇业务处置流程画布。只用于界面可视化，不写回生产数据。'
        + '每完成一个业务步骤调用一次；判断分支用 decision，需要人员核对用 confirmation 并给出 confirmation_prompt 和 options。'
        + '不要用它代替真实业务查询，也不要在普通对话中调用。',
      parameters: {
        flow_id: { type: 'string', required: true, description: '本次异常处置的 flow_id，来自异常提示词，不要改。' },
        event: { type: 'string', required: true, enum: [...EVENTS], description: 'start/任务/判断/子流程/人工确认/结论/路由/结束。' },
        node_id: { type: 'string', required: true, description: '稳定节点 ID，同一节点更新时复用。' },
        parent_id: { type: 'string', description: '父节点 ID；开始节点可省略。' },
        parent_ids: { type: 'array', items: { type: 'string' }, description: '多个前置节点 ID；汇合/并行分析时使用，可与 parent_id 同时提供。' },
        title: { type: 'string', required: true, description: '节点标题，例如“评估交付影响”。' },
        detail: { type: 'string', description: '节点说明、判断依据或处置结果。' },
        thought: { type: 'string', description: '一句简短的推理摘要，说明为什么要这样处理；不要写隐藏思维链，只写可复核的依据。' },
        lane: { type: 'string', description: '业务泳道，例如“分析/智能体”“决策/人”。' },
        status: { type: 'string', enum: [...STATUSES], description: '节点状态，默认 done。' },
        requires_confirmation: { type: 'boolean', description: '是否弹出人工确认。' },
        confirmation_prompt: { type: 'string', description: '人工确认弹窗文案。' },
        options: { type: 'array', items: { type: 'string' }, description: '确认选项，最多 4 个；默认确认/驳回。' },
      },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      async execute(args, exec) {
        if (!exec.agent) throw new Error('请在对话中使用业务处置流程')
        const flow = String(args.flow_id || '').trim()
        const node = String(args.node_id || '').trim()
        const parent = args.parent_id ? String(args.parent_id).trim() : ''
        const parents = Array.isArray(args.parent_ids)
          ? args.parent_ids.map(value => String(value).trim()).filter(Boolean).slice(0, 8)
          : []
        const title = String(args.title || '').trim()
        if (!/^[A-Za-z0-9_-]{1,80}$/u.test(flow)) throw new Error('flow_id 需为 1–80 位字母、数字、下划线或短横线')
        if (!/^[A-Za-z0-9_-]{1,80}$/u.test(node)) throw new Error('node_id 需为 1–80 位字母、数字、下划线或短横线')
        if (parent && !/^[A-Za-z0-9_-]{1,80}$/u.test(parent)) throw new Error('parent_id 格式无效')
        for (const id of parents) {
          if (!/^[A-Za-z0-9_-]{1,80}$/u.test(id)) throw new Error('parent_ids 格式无效')
        }
        if (!title || title.length > 120) throw new Error('title 需为 1–120 字')
        const detail = String(args.detail || '').slice(0, 600)
        const thought = String(args.thought || '').slice(0, 300)
        const lane = String(args.lane || '').slice(0, 40)
        const options = Array.isArray(args.options)
          ? args.options.map(value => String(value).trim().slice(0, 20)).filter(Boolean).slice(0, 4)
          : []
        if (args.requires_confirmation && !String(args.confirmation_prompt || '').trim()) {
          throw new Error('需要人工确认时必须提供 confirmation_prompt')
        }
        return JSON.stringify({
          ok: true,
          flow_id: flow,
          event: args.event,
          node_id: node,
          parent_id: parent || null,
          parent_ids: parents,
          title,
          detail,
          thought,
          lane,
          status: args.status || 'done',
          requires_confirmation: Boolean(args.requires_confirmation),
          confirmation_prompt: String(args.confirmation_prompt || '').slice(0, 300),
          options: options.length ? options : ['确认', '驳回'],
        })
      },
    }))
  })
}
