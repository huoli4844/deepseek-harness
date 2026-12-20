/** 导航工具与同源桥接：复用企业会话鉴权，只操作界面，不访问业务数据库。 */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms, FormLease } from '../plugins/yuanshu-business-forms/index.ts'
import { navigationReceiptSchema, navigationRequestSchema, navigationSnapshotSchema } from './model.ts'
import { NavigationStore } from './store.ts'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from '../host-locale.ts'

function owner(lease: FormLease): string { return `${lease.identity.tenant}:${lease.identity.user}` }

function navigationTool(scope: Context, forms: BusinessForms, store: NavigationStore, language: HostLanguage) {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  return defineTool({
    name: 'yuanshu_workbench_navigate',
    description: t(
      '操作当前元枢工作台页面。list读取当前可见入口和页签；open请求跳转；status确认真实结果。用户要求打开/进入页面时先list，按原始id调用open。项目管理可传project_code和tab。只切换页面，不保存、提交或删除数据；有编辑表单时停止。pending不是跳转成功，需status得到completed才能告知完成。',
      'Operate the current YuanShu workbench page. list reads currently visible entries and tabs; open requests navigation; status confirms the real result. When the user asks to open or enter a page, call list first and call open with the original id. Project management may pass project_code and tab. Switches pages only; does not save, submit, or delete data; stop when an edit form is present. pending is not a successful navigation; call status and only tell the employee it is complete after completed.'),
    parameters: { mode: { type: 'string', required: true, enum: ['list', 'open', 'status'] },
      target: { type: 'string' }, tab: { type: 'string' }, project_code: { type: 'string' }, request_id: { type: 'string' } },
    output: { schema: { type: 'string' }, render: (_args, result) => [{ type: 'text', text: result }] },
    async execute(args, exec) {
      const lang = hostLanguage(scope)
      if (!exec.agent || exec.agent.session.header.origin === 'subagent') {
        throw new Error(localized(lang, '请在当前工作台主对话中导航', 'Navigate in the main workbench conversation'))
      }
      const lease = forms.require(exec.agent.id)
      if (lease.session !== exec.agent.session) throw new Error(localized(lang, '导航会话归属不一致', 'Navigation session ownership mismatch'))
      const entry = store.read(exec.agent.id, owner(lease))
      if (args.mode === 'list') return JSON.stringify(entry.snapshot)
      if (args.mode === 'open') return JSON.stringify(store.open(exec.agent.id, owner(lease), navigationRequestSchema.parse({
        target: args.target, ...(args.tab ? { tab: args.tab } : {}), ...(args.project_code ? { projectCode: args.project_code } : {}),
      })))
      // 给界面一次处理机会；不等待耗时业务加载，不伪报跳转成功。
      if (entry.receipt?.state === 'pending') await new Promise(resolve => setTimeout(resolve, 900))
      const receipt = store.read(exec.agent.id, owner(lease)).receipt
      if (!receipt || receipt.id !== args.request_id) throw new Error(localized(lang, '未找到该导航请求', 'Navigation request not found'))
      return JSON.stringify(receipt)
    },
  })
}

/** 注册动态导航发现、跳转、回执查询与浏览器桥接；语言切换时重新注册工具描述。 */
export function registerWorkbenchNavigation(ctx: Context, forms: BusinessForms): void {
  const store = new NavigationStore()
  registerLocalizedTools(ctx, language => [ctx.tools.register(navigationTool(ctx, forms, store, language))])
  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: '/yuanshu-workbench/navigation', auth: 'required',
    async handler(req, res) {
      const send = (status: number, data?: unknown) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify({ data })) }
      try {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const session = url.searchParams.get('session_id') ?? ''
        const authorization = req.headers.authorization
        const tenant = req.headers['x-active-tenant']
        if (!authorization || typeof tenant !== 'string') { send(401); return }
        const lease = forms.browser(session, { authorization, tenant })
        if (req.method === 'GET' && url.pathname === '/yuanshu-workbench/navigation/pending') { send(200, store.read(session, owner(lease)).command ?? null); return }
        if (req.method !== 'POST' || !['/yuanshu-workbench/navigation/snapshot', '/yuanshu-workbench/navigation/receipt'].includes(url.pathname)) {
          send(405); return
        }
        if (req.headers['sec-fetch-site'] === 'cross-site' || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) {
          send(403); return
        }
        const chunks: Buffer[] = []; let length = 0
        for await (const chunk of req) {
          const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
          length += bytes.length
          if (length > 65536) { send(413); return }
          chunks.push(bytes)
        }
        const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (url.pathname.endsWith('/snapshot')) store.publish(session, owner(lease), navigationSnapshotSchema.parse(value))
        else store.finish(session, owner(lease), navigationReceiptSchema.parse(value))
        send(200, true)
      } catch { send(400) }
    },
  }), 'yuanshu: navigation bridge')
}
