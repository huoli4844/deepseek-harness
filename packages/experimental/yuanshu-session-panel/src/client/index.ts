/** 会话运行面板插件：复用原生右侧栏，不提供左侧菜单，不调用业务后台或模型。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { Container } from './Container.tsx'
import { ConversationBanner } from './ConversationBanner.tsx'
import { panelSources } from './source.ts'

const id = '@deepseek-ai/dsh-yuanshu-session-panel'
const kind = 'yuanshu-session-panel'

/** 面板只依赖已装配的会话、布局与侧栏服务。 */
export const inject = ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'layout']

/** 注册单实例右栏页，并在宽屏新会话首次展示时默认打开。 */
export function apply(ctx: Context): void {
  if (!isHangyuTenant()) return
  ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
    name: 'conversation.hero.frame', id: 'hangyu-conversation-banner',
  }, ConversationBanner))
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id, kind, title: () => '运行面板', fixedWidth: 355,
    guide: [{ id: 'open', order: 15, title: () => '运行面板', description: () => '查看会话运行状态、智能体协作和任务进度' }],
  }), 'yuanshu-session-panel: tab')
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab', key: id,
    inject: sessionId => ({ hooks: { ...panelSources(ctx.sessions, sessionId) } }),
  }, Container))
  ctx.effect(() => {
    const visited = new Set<string>()
    const reveal = () => {
      const sessionId = ctx.sidebarRight.mounted.getSnapshot()
      if (!sessionId || visited.has(sessionId) || ctx.layout.panelInfo.getSnapshot().activePanelId !== null) return
      if (!window.matchMedia('(min-width: 1100px)').matches) return
      visited.add(sessionId)
      if (ctx.sidebarRight.tabsIn(sessionId).some(tab => tab.kind !== 'guide')) return
      ctx.sidebarRight.openTabIn(sessionId, kind)
    }
    const stopSession = ctx.sidebarRight.mounted.subscribe(reveal)
    const stopPanel = ctx.layout.panelInfo.subscribe(reveal)
    reveal()
    return () => { stopSession(); stopPanel() }
  }, 'yuanshu-session-panel: default open')
}
