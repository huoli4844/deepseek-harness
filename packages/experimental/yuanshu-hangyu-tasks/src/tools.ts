/** 航宇对话待办工具；只读写独立的航宇清单。 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { localizeDemoTodoItem, localizeDemoTodoItems } from './demo-items.ts'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from './locale.ts'
import {
  normalizeHangyuTodoDueAt, normalizeHangyuTodoNote, normalizeHangyuTodoTitle, priorityPatch, type HangyuTodoItem,
} from './model.ts'
import type { HangyuTodoStore } from './store.ts'

function textFor(language: HostLanguage) {
  return (zh: string, en: string): string => localized(language, zh, en)
}

function textOutput() {
  return { schema: { type: 'string' as const }, render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }] }
}

function idParameter(text: (zh: string, en: string) => string) {
  return { type: 'string' as const, required: true as const, description: text('待办标识，来自 hangyu_todo_list。', 'Todo id from hangyu_todo_list.') }
}

function storeFor(
  ctx: Context,
  forOwner: (key: string) => HangyuTodoStore,
  agent: Agent | undefined,
  language: HostLanguage,
): HangyuTodoStore {
  assertMainSession(agent, language)
  return forOwner(ctx.yuanshuTodoIdentity.session(agent.session, 'hangyu'))
}

function todoSession(ctx: Context, forOwner: (key: string) => HangyuTodoStore, agent: Agent | undefined) {
  const lang = hostLanguage(ctx)
  return { lang, store: storeFor(ctx, forOwner, agent, lang) }
}

function listTool(ctx: Context, forOwner: (key: string) => HangyuTodoStore, language: HostLanguage) {
  const text = textFor(language)
  return defineTool({
    name: 'hangyu_todo_list',
    description: text(
      '读取航宇智造专属待办清单。整理航宇待办前先读取，避免重复添加；默认返回未完成事项，需要查看已完成记录时传 includeDone=true。',
      'Read the Hangyu Intelligent Manufacturing dedicated todo list. Read it before organizing Hangyu todos to avoid duplicates; returns unfinished items by default, and pass includeDone=true to view completed records.'),
    parameters: {
      includeDone: { type: 'boolean', description: text(
        '是否同时返回已完成待办，默认 false。', 'Whether to include completed todos; defaults to false.') },
    },
    output: textOutput(),
    async execute(args, exec) {
      const { lang, store } = todoSession(ctx, forOwner, exec.agent)
      const items = localizeDemoTodoItems(await store.list(), lang)
      return JSON.stringify((args.includeDone ? items : items.filter(item => !item.done)).map(toWire))
    },
  })
}

function addTool(ctx: Context, forOwner: (key: string) => HangyuTodoStore, language: HostLanguage) {
  const text = textFor(language)
  return defineTool({
    name: 'hangyu_todo_add',
    description: text(
      '员工确认航宇待办整理结果后，向航宇专属清单新增待办。',
      'Add a todo to the Hangyu dedicated list after the employee confirms the organized Hangyu todos.'),
    parameters: {
      title: { type: 'string', required: true, description: text(
        '只写事项名称，不含优先级，最多 120 个字符。', 'Write only the item name without priority; at most 120 characters.') },
      priority: { type: 'string', enum: ['P0', 'P1', 'P2', 'P3', '高', '中', '低'], description: text(
        '优先级，未指定时省略。', 'Priority; omit when not specified.') },
      dueAt: { type: 'string', description: text('可选时间节点，ISO 8601 格式。', 'Optional due time in ISO 8601 format.') },
      note: { type: 'string', description: text('可选补充说明，最多 500 个字符。', 'Optional note; at most 500 characters.') },
    },
    output: textOutput(),
    async execute(args, exec) {
      const { lang, store } = todoSession(ctx, forOwner, exec.agent)
      return JSON.stringify(toWire(await store.add({
        title: normalizeHangyuTodoTitle(args.title, lang),
        ...priorityPatch(args.priority, lang),
        dueAt: normalizeHangyuTodoDueAt(args.dueAt, lang),
        note: normalizeHangyuTodoNote(args.note, lang),
      })))
    },
  })
}

function completeTool(ctx: Context, forOwner: (key: string) => HangyuTodoStore, language: HostLanguage) {
  const text = textFor(language)
  return defineTool({
    name: 'hangyu_todo_complete',
    description: text(
      '将员工明确指定的航宇待办标记为已完成。',
      'Mark the Hangyu todo explicitly specified by the employee as completed.'),
    parameters: { id: idParameter(text) },
    output: textOutput(),
    async execute(args, exec) {
      const { lang, store } = todoSession(ctx, forOwner, exec.agent)
      const item = await store.update(args.id, { done: true })
      if (item === undefined) throw new Error(localized(lang, '未找到这条航宇待办', 'Hangyu todo not found'))
      return JSON.stringify(toWire(localizeDemoTodoItem(item, lang)))
    },
  })
}

function updateTool(ctx: Context, forOwner: (key: string) => HangyuTodoStore, language: HostLanguage) {
  const text = textFor(language)
  return defineTool({
    name: 'hangyu_todo_update',
    description: text(
      '修改员工明确指定的航宇待办内容、时间或说明。',
      'Update the title, due time, or note of the Hangyu todo explicitly specified by the employee.'),
    parameters: {
      id: idParameter(text),
      title: { type: 'string', description: text('只写事项名称，不含优先级。', 'Write only the item name without priority.') },
      priority: { type: 'string', enum: ['P0', 'P1', 'P2', 'P3', '高', '中', '低', ''], description: text(
        '优先级，空字符串清除。', 'Priority; pass an empty string to clear.') },
      dueAt: { type: 'string', description: text('新的时间节点；传空字符串清除。', 'New due time; pass an empty string to clear.') },
      note: { type: 'string', description: text('新的说明；传空字符串清除。', 'New note; pass an empty string to clear.') },
      done: { type: 'string', enum: ['true', 'false'], description: text('是否已完成。', 'Whether the todo is completed.') },
    },
    output: textOutput(),
    async execute(args, exec) {
      const { lang, store } = todoSession(ctx, forOwner, exec.agent)
      const item = await store.update(args.id, {
        ...priorityPatch(args.priority, lang),
        ...(args.title === undefined ? {} : { title: normalizeHangyuTodoTitle(args.title, lang) }),
        ...(args.dueAt === undefined ? {} : { dueAt: normalizeHangyuTodoDueAt(args.dueAt, lang) }),
        ...(args.note === undefined ? {} : { note: normalizeHangyuTodoNote(args.note, lang) }),
        ...(args.done === undefined ? {} : { done: args.done === 'true' }),
      })
      if (item === undefined) throw new Error(localized(lang, '未找到这条航宇待办', 'Hangyu todo not found'))
      return JSON.stringify(toWire(localizeDemoTodoItem(item, lang)))
    },
  })
}

function removeTool(ctx: Context, forOwner: (key: string) => HangyuTodoStore, language: HostLanguage) {
  const text = textFor(language)
  return defineTool({
    name: 'hangyu_todo_remove',
    description: text(
      '仅在员工明确要求删除时移除指定航宇待办。',
      'Remove the specified Hangyu todo only when the employee explicitly asks to delete it.'),
    parameters: { id: idParameter(text) },
    output: textOutput(),
    async execute(args, exec) {
      const { lang, store } = todoSession(ctx, forOwner, exec.agent)
      if (!await store.remove(args.id)) throw new Error(localized(lang, '未找到这条航宇待办', 'Hangyu todo not found'))
      return localized(lang, '已删除航宇待办', 'Hangyu todo deleted')
    },
  })
}

/**
 * 注册航宇清单的查询和编辑工具。
 * @param ctx - 已注入 tools 的插件上下文。
 * @param forOwner - 按员工标识取得独立待办存储。
 */
export function registerHangyuTodoTools(ctx: Context, forOwner: (key: string) => HangyuTodoStore): void {
  registerLocalizedTools(ctx, (language) => {
    const disposers = [
      ctx.tools.register(listTool(ctx, forOwner, language)),
      ctx.tools.register(addTool(ctx, forOwner, language)),
      ctx.tools.register(completeTool(ctx, forOwner, language)),
      ctx.tools.register(updateTool(ctx, forOwner, language)),
      ctx.tools.register(removeTool(ctx, forOwner, language)),
    ]
    return () => { for (const dispose of disposers) dispose() }
  })
}

function assertMainSession(agent: Agent | undefined, language: HostLanguage): asserts agent is Agent {
  if (!agent || agent.session.header.origin === 'subagent') {
    throw new Error(localized(language, '请在员工主对话中操作航宇待办', 'Manage Hangyu todos in the employee main conversation'))
  }
}

function toWire(item: HangyuTodoItem): object {
  return { id: item.id, title: item.title, priority: item.priority ?? null, dueAt: item.dueAt, note: item.note, done: item.done }
}
