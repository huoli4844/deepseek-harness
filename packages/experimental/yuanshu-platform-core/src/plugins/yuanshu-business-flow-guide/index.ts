/** 流程引导入口：注册只读工具、业务技能和成功事件编排；不执行后续业务写入。 */
import type { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { appendPluginRecord, pluginRecordOf } from '@deepseek-ai/dsh-session-store'
import type { Session } from '@deepseek-ai/dsh-session'
import type { BusinessForms, FormLease } from '../yuanshu-business-forms/index.ts'
import type { EmployeeAccessStore } from '../../employee-access.ts'
import type { createSwaggerLookup } from '../yuanshu-equipment-intake/swagger-create-catalog.ts'
import { registerBusinessSkill } from '../yuanshu-equipment-intake/capability-skill.ts'
import { registerEnterpriseReadTools } from '../yuanshu-enterprise-read/tools.ts'
import { FlowGuideSource } from './source.ts'
import { onBusinessSuccess } from './success-events.ts'
import type { BusinessSuccess } from './model.ts'
import { field } from '../../business-forms/model.ts'
import { successFromRecord } from './viewmodel.ts'
import { registerFlowGuideTools } from './tools.ts'
import { hostLanguage, localizedFor } from '../../host-locale.ts'
import { FLOW_GUIDE_INSTRUCTION, FLOW_GUIDE_SKILL, FLOW_GUIDE_STEP_HINT, FLOW_GUIDE_UNVERIFIED } from '../../locale-prompts.ts'

declare module '@deepseek-ai/dsh-session/types' {
  interface PluginRecordMap {
    'plugin:yuanshu-workbench/flow-success': BusinessSuccess
    'plugin:yuanshu-workbench/flow-target': { readonly flowKey: string }
  }
}
declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'yuanshu-flow-guide': { kind: 'yuanshu-flow-guide' }
  }
}
/** 每次请求读取当前 Host 语言，使流程引导提示与技能跟着设置实时切换。 */
function instructionFor(ctx: Context): string {
  return localizedFor(ctx, FLOW_GUIDE_INSTRUCTION.zh, FLOW_GUIDE_INSTRUCTION.en)
}

/** 读取最近一次真实成功事件，重启后仍可沿用事项目标，但必须重新查询事实。 */
export async function latestFlowSuccess(ctx: Context, session: Session): Promise<BusinessSuccess | undefined> {
  const snapshot = await ctx.sessionQuery.readSession(session.id)
  for (const event of [...snapshot.events].reverse()) {
    const record = pluginRecordOf(event)
    if (record?.type === 'plugin:yuanshu-workbench/flow-success') return successFromRecord(record.data)
  }
}

/** 注册入口及成功后的自动只读引导，所有异步工作在卸载时取消。 */
export function registerFlowGuide(ctx: Context, forms: BusinessForms, api: string,
  lookup: ReturnType<typeof createSwaggerLookup>, skillPath: string, access?: EmployeeAccessStore): void {
  const source = new FlowGuideSource(forms, api, lookup, access)
  registerEnterpriseReadTools(ctx, forms, source.enterprise)
  const lifetime = new AbortController(), seen = new Set<string>()
  async function selected(lease: FormLease, flowKey?: string): Promise<string | undefined> {
    forms.browser(lease.session.id, lease.credential)
    if (flowKey) {
      appendPluginRecord(lease.session, 'plugin:yuanshu-workbench/flow-target', { flowKey })
      await ctx.sessions.flush(lease.session)
      return flowKey
    }
    const snapshot = await ctx.sessionQuery.readSession(lease.session.id)
    for (const event of [...snapshot.events].reverse()) {
      const record = pluginRecordOf(event)
      if (record?.type !== 'plugin:yuanshu-workbench/flow-target') continue
      const key = field(record.data, 'flowKey')
      if (typeof key === 'string' && /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/u.test(key)) return key
    }
  }
  registerFlowGuideTools(ctx, forms, source, lease => latestFlowSuccess(ctx, lease.session), selected)
  registerBusinessSkill(ctx, {
    name: 'yuanshu-business-flow-guide', description: FLOW_GUIDE_SKILL.description,
    path: skillPath, rank: 595, guidance: FLOW_GUIDE_SKILL.guidance,
  })
  ctx.effect(() => () => { lifetime.abort(); seen.clear() }, 'yuanshu: dispose flow guide')
  ctx.effect(() => onBusinessSuccess(forms, (event) => {
    const identity = `${event.session}:${event.id}`
    if (seen.has(identity)) return
    seen.add(identity)
    if (seen.size > 1000) seen.delete(seen.values().next().value ?? '')
    void deliver(event).catch(() => { ctx.logger.warn('yuanshu: flow guidance unavailable after successful business operation') })
  }), 'yuanshu: business success flow guidance')
  async function deliver(event: BusinessSuccess): Promise<void> {
    const lease = forms.require(event.session)
    appendPluginRecord(lease.session, 'plugin:yuanshu-workbench/flow-success', event)
    await ctx.sessions.flush(lease.session)
    const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(60_000)])
    let guidance: unknown
    try { guidance = await source.afterSuccess(lease, event, signal, undefined, await selected(lease), hostLanguage(ctx)) }
    catch { guidance = { state: 'unknown', reason: localizedFor(ctx, FLOW_GUIDE_UNVERIFIED.zh, FLOW_GUIDE_UNVERIFIED.en) } }
    if (lifetime.signal.aborted) return
    forms.browser(lease.session.id, lease.credential)
    const agent = ctx.get('agents')?.get(lease.session.id)
    if (!agent || agent.session !== lease.session) return
    agent.followup(createUserMessage({ source: { kind: 'yuanshu-flow-guide' }, content: [{ type: 'text',
      text: instructionFor(ctx) + '\n' + JSON.stringify({ operation: { title: event.title, recordId: event.recordId, outcome: 'success' }, guidance }) }] }))
    await ctx.sessions.flush(lease.session)
  }
  ctx.on('agent/pre-step', async ({ agent, messages }, next) => {
    const decision = await next()
    if (decision.kind !== 'enter' || agent.session.header.origin === 'subagent') return decision
    const relevant = messages.some(message => message.source.kind === 'user' && message.content.some(block => block.type === 'text'
      && /下一步|接下来|业务流程|流程指导|怎么办理|怎么操作|继续办理/u.test(block.text)))
    if (!relevant) return decision
    try { forms.require(agent.id) } catch { return decision }
    return { ...decision, messages: [...decision.messages, createUserMessage({ source: { kind: 'yuanshu-flow-guide' },
      content: [{ type: 'text', text: instructionFor(ctx) + localizedFor(ctx, FLOW_GUIDE_STEP_HINT.zh, FLOW_GUIDE_STEP_HINT.en) }] })] }
  })
}
