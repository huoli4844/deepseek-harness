/** 航宇对话待办工具；只读写独立的航宇清单。 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { defineTool } from '@deepseek-ai/dsh-tools'
import {
  normalizeHangyuTodoDueAt, normalizeHangyuTodoNote, normalizeHangyuTodoTitle, priorityPatch, type HangyuTodoItem,
} from './model.ts'
import type { HangyuTodoStore } from './store.ts'

/** 注册航宇清单的查询和编辑工具。 */
export function registerHangyuTodoTools(ctx: Context, forOwner: (key: string) => HangyuTodoStore): void {
  ctx.tools.register(defineTool({
    name: 'hangyu_todo_list',
    description: '读取航宇智造专属待办清单。整理航宇待办前先读取，避免重复添加；默认返回未完成事项，需要查看已完成记录时传 includeDone=true。',
    parameters: {
      includeDone: { type: 'boolean', description: '是否同时返回已完成待办，默认 false。' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      assertMainSession(exec.agent)
      const store = forOwner(ctx.yuanshuTodoIdentity.session(exec.agent.session, 'hangyu'))
      const items = await store.list()
      return JSON.stringify((args.includeDone ? items : items.filter(item => !item.done)).map(toWire))
    },
  }))
  ctx.tools.register(defineTool({
    name: 'hangyu_todo_add',
    description: '员工确认航宇待办整理结果后，向航宇专属清单新增待办。',
    parameters: {
      title: { type: 'string', required: true, description: '只写事项名称，不含优先级，最多 120 个字符。' },
      priority: { type: 'string', enum: ['P0', 'P1', 'P2', 'P3', '高', '中', '低'], description: '优先级，未指定时省略。' },
      dueAt: { type: 'string', description: '可选时间节点，ISO 8601 格式。' },
      note: { type: 'string', description: '可选补充说明，最多 500 个字符。' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      assertMainSession(exec.agent)
      const store = forOwner(ctx.yuanshuTodoIdentity.session(exec.agent.session, 'hangyu'))
      return JSON.stringify(toWire(await store.add({
        title: normalizeHangyuTodoTitle(args.title),
        ...priorityPatch(args.priority),
        dueAt: normalizeHangyuTodoDueAt(args.dueAt),
        note: normalizeHangyuTodoNote(args.note),
      })))
    },
  }))
  ctx.tools.register(defineTool({
    name: 'hangyu_todo_complete',
    description: '将员工明确指定的航宇待办标记为已完成。',
    parameters: { id: { type: 'string', required: true, description: '待办标识，来自 hangyu_todo_list。' } },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      assertMainSession(exec.agent)
      const store = forOwner(ctx.yuanshuTodoIdentity.session(exec.agent.session, 'hangyu'))
      const item = await store.update(args.id, { done: true })
      if (item === undefined) throw new Error('未找到这条航宇待办')
      return JSON.stringify(toWire(item))
    },
  }))
  ctx.tools.register(defineTool({
    name: 'hangyu_todo_update',
    description: '修改员工明确指定的航宇待办内容、时间或说明。',
    parameters: {
      id: { type: 'string', required: true, description: '待办标识，来自 hangyu_todo_list。' },
      title: { type: 'string', description: '只写事项名称，不含优先级。' },
      priority: { type: 'string', enum: ['P0', 'P1', 'P2', 'P3', '高', '中', '低', ''], description: '优先级，空字符串清除。' },
      dueAt: { type: 'string', description: '新的时间节点；传空字符串清除。' },
      note: { type: 'string', description: '新的说明；传空字符串清除。' },
      done: { type: 'string', enum: ['true', 'false'], description: '是否已完成。' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      assertMainSession(exec.agent)
      const store = forOwner(ctx.yuanshuTodoIdentity.session(exec.agent.session, 'hangyu'))
      const item = await store.update(args.id, {
        ...priorityPatch(args.priority),
        ...(args.title === undefined ? {} : { title: normalizeHangyuTodoTitle(args.title) }),
        ...(args.dueAt === undefined ? {} : { dueAt: normalizeHangyuTodoDueAt(args.dueAt) }),
        ...(args.note === undefined ? {} : { note: normalizeHangyuTodoNote(args.note) }),
        ...(args.done === undefined ? {} : { done: args.done === 'true' }),
      })
      if (item === undefined) throw new Error('未找到这条航宇待办')
      return JSON.stringify(toWire(item))
    },
  }))
  ctx.tools.register(defineTool({
    name: 'hangyu_todo_remove',
    description: '仅在员工明确要求删除时移除指定航宇待办。',
    parameters: { id: { type: 'string', required: true, description: '待办标识，来自 hangyu_todo_list。' } },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      assertMainSession(exec.agent)
      const store = forOwner(ctx.yuanshuTodoIdentity.session(exec.agent.session, 'hangyu'))
      if (!await store.remove(args.id)) throw new Error('未找到这条航宇待办')
      return '已删除航宇待办'
    },
  }))
}

function assertMainSession(agent: Agent | undefined): asserts agent is Agent {
  if (!agent || agent.session.header.origin === 'subagent') throw new Error('请在员工主对话中操作航宇待办')
}

function toWire(item: HangyuTodoItem): object {
  return { id: item.id, title: item.title, priority: item.priority ?? null, dueAt: item.dueAt, note: item.note, done: item.done }
}
