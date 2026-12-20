/** 业务处置流程事件工具：只把结构化的业务步骤交给前端可视化，不写业务数据。 */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from './locale.ts'

const EVENTS = ['start', 'task', 'decision', 'subflow', 'confirmation', 'conclusion', 'route', 'end'] as const
const STATUSES = ['pending', 'running', 'done', 'waiting', 'error'] as const

interface ProcessArgs {
  readonly flow_id: string
  readonly event: string
  readonly node_id: string
  readonly parent_id?: string
  readonly parent_ids?: readonly string[]
  readonly title: string
  readonly detail?: string
  readonly thought?: string
  readonly lane?: string
  readonly status?: string
  readonly requires_confirmation?: boolean
  readonly confirmation_prompt?: string
  readonly options?: readonly string[]
}

function normalizeProcessArgs(args: ProcessArgs, language: HostLanguage) {
  const flow = args.flow_id.trim()
  const node = args.node_id.trim()
  const parent = args.parent_id?.trim() ?? ''
  const parents = (args.parent_ids ?? []).map(value => value.trim()).filter(value => value !== '').slice(0, 8)
  const title = args.title.trim()
  if (!/^[A-Za-z0-9_-]{1,80}$/u.test(flow)) {
    throw new Error(localized(language, 'flow_id 需为 1–80 位字母、数字、下划线或短横线',
      'flow_id must be 1–80 letters, digits, underscores, or hyphens'))
  }
  if (!/^[A-Za-z0-9_-]{1,80}$/u.test(node)) {
    throw new Error(localized(language, 'node_id 需为 1–80 位字母、数字、下划线或短横线',
      'node_id must be 1–80 letters, digits, underscores, or hyphens'))
  }
  if (parent && !/^[A-Za-z0-9_-]{1,80}$/u.test(parent)) {
    throw new Error(localized(language, 'parent_id 格式无效', 'parent_id format is invalid'))
  }
  for (const id of parents) {
    if (!/^[A-Za-z0-9_-]{1,80}$/u.test(id)) {
      throw new Error(localized(language, 'parent_ids 格式无效', 'parent_ids format is invalid'))
    }
  }
  if (!title || title.length > 120) {
    throw new Error(localized(language, 'title 需为 1–120 字', 'title must be 1–120 characters'))
  }
  const options = (args.options ?? []).map(value => value.trim().slice(0, 20)).filter(value => value !== '').slice(0, 4)
  if (args.requires_confirmation && !args.confirmation_prompt?.trim()) {
    throw new Error(localized(language, '需要人工确认时必须提供 confirmation_prompt',
      'confirmation_prompt is required when human confirmation is needed'))
  }
  return {
    flow, node, parent, parents, title, options,
    detail: args.detail?.slice(0, 600) ?? '',
    thought: args.thought?.slice(0, 300) ?? '',
    lane: args.lane?.slice(0, 40) ?? '',
    prompt: args.confirmation_prompt?.slice(0, 300) ?? '',
  }
}

function processTool(scope: Context, language: HostLanguage) {
  const text = (zh: string, en: string): string => localized(language, zh, en)
  return defineTool({
    name: 'hangyu_business_process',
    description: text(
      '把当前异常处置中的一步写入航宇业务处置流程画布。只用于界面可视化，不写回生产数据。每完成一个业务步骤调用一次；判断分支用 decision，需要人员核对用 confirmation 并给出 confirmation_prompt 和 options。不要用它代替真实业务查询，也不要在普通对话中调用。',
      'Write one step of the current anomaly disposal into the Hangyu business disposal flow canvas. Used only for UI visualization and does not write back to production data. Call once per completed business step; use decision for branches, and confirmation with confirmation_prompt and options when human review is needed. Do not use it to replace real business queries or call it in ordinary conversations.'),
    parameters: {
      flow_id: { type: 'string', required: true, description: text(
        '本次异常处置的 flow_id，来自异常提示词，不要改。',
        'flow_id of this anomaly disposal, from the anomaly prompt; do not change it.') },
      event: { type: 'string', required: true, enum: [...EVENTS], description: text(
        'start/任务/判断/子流程/人工确认/结论/路由/结束。',
        'start / task / decision / subflow / confirmation / conclusion / route / end.') },
      node_id: { type: 'string', required: true, description: text(
        '稳定节点 ID，同一节点更新时复用。', 'Stable node ID; reuse when updating the same node.') },
      parent_id: { type: 'string', description: text(
        '父节点 ID；开始节点可省略。', 'Parent node ID; may be omitted for the start node.') },
      parent_ids: { type: 'array', items: { type: 'string' }, description: text(
        '多个前置节点 ID；汇合/并行分析时使用，可与 parent_id 同时提供。',
        'Multiple predecessor node IDs; used for joins or parallel analysis and may be provided together with parent_id.') },
      title: { type: 'string', required: true, description: text(
        '节点标题，例如“评估交付影响”。', 'Node title, for example "Assess delivery impact".') },
      detail: { type: 'string', description: text(
        '节点说明、判断依据或处置结果。', 'Node description, decision basis, or disposal result.') },
      thought: { type: 'string', description: text(
        '一句简短的推理摘要，说明为什么要这样处理；不要写隐藏思维链，只写可复核的依据。',
        'A short reasoning summary explaining why this is handled this way; do not write hidden chain-of-thought, only verifiable evidence.') },
      lane: { type: 'string', description: text(
        '业务泳道，例如“分析/智能体”“决策/人”。', 'Business lane, for example "Analysis/Agent" or "Decision/Human".') },
      status: { type: 'string', enum: [...STATUSES], description: text(
        '节点状态，默认 done。', 'Node status; defaults to done.') },
      requires_confirmation: { type: 'boolean', description: text(
        '是否弹出人工确认。', 'Whether to show a human confirmation prompt.') },
      confirmation_prompt: { type: 'string', description: text(
        '人工确认弹窗文案。', 'Human confirmation prompt text.') },
      options: { type: 'array', items: { type: 'string' }, description: text(
        '确认选项，最多 4 个；默认确认/驳回。', 'Confirmation options, at most 4; defaults to Confirm/Reject.') },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    execute(args, exec) {
      const lang = hostLanguage(scope)
      if (!exec.agent) throw new Error(localized(lang, '请在对话中使用业务处置流程', 'Use the business disposal flow in a conversation'))
      const value = normalizeProcessArgs(args, lang)
      return Promise.resolve(JSON.stringify({
        ok: true,
        flow_id: value.flow,
        event: args.event,
        node_id: value.node,
        parent_id: value.parent || null,
        parent_ids: value.parents,
        title: value.title,
        detail: value.detail,
        thought: value.thought,
        lane: value.lane,
        status: args.status || 'done',
        requires_confirmation: Boolean(args.requires_confirmation),
        confirmation_prompt: value.prompt,
        options: value.options.length ? value.options : lang === 'en' ? ['Confirm', 'Reject'] : ['确认', '驳回'],
      }))
    },
  })
}

/** 注册一条流程事件；模型每完成一个业务步骤调用一次。 */
export function registerHangyuProcessTool(ctx: Context): void {
  ctx.inject(['tools'], (scope) => {
    registerLocalizedTools(scope, language => [scope.tools.register(processTool(scope, language))])
  })
}
