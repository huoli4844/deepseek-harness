/** 会话运行面板插件：复用原生右侧栏，不提供左侧菜单，不调用业务后台或模型。 */
import type { ReactNode } from 'react'
import { createElement } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import {
  createLocaleScope, isHangyuTenant, useLocaleText,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { en, zh, SESSION_PANEL_NAMESPACE } from './locales.ts'
import { Container } from './Container.tsx'
import { ConversationBanner } from './ConversationBanner.tsx'
import { OntologyMentionDock } from './ontology-flow/OntologyMentionDock.tsx'
import { OntologyFlowView } from './ontology-flow/OntologyFlowView.tsx'
import {
  ONTOLOGY_FLOW_VIEW_ID, ONTOLOGY_NODE_FOCUS_KIND, registerOntologyFlowFocus, type OntologyNodeFocus,
} from './ontology-flow/focus.ts'
import type { MentionMessage } from './ontology-flow/mentions.ts'
import { TurnMessageStore } from './ontology-flow/turn-message-store.ts'
import { panelSources } from './source.ts'

const id = '@deepseek-ai/dsh-yuanshu-session-panel'
const kind = 'yuanshu-session-panel'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 会话运行面板的运行状态、本体流程、证据链与隔离原型文案。 */
    'yuanshu.sessionPanel': keyof typeof en
  }
}

/** 面板只依赖已装配的会话、布局、侧栏与语言服务。 */
export const inject = ['slots', 'locale', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'layout', 'uiConversation']

/** 侧栏页签标题使用当前语言实时渲染，避免页签打开时捕获的语言固定不变。 */
function PanelTabTitle(): ReactNode {
  const t = useLocaleText()
  return t('panel.tab.title')
}

/** 注册单实例右栏页，并在宽屏对话视图默认展示运行面板。 */
export function apply(ctx: Context): void {
  if (!isHangyuTenant()) return
  ctx.effect(() => ctx.locale.register(SESSION_PANEL_NAMESPACE, { en, zh }), 'yuanshu-session-panel: locale')
  const { Provider, t } = createLocaleScope(ctx.locale, SESSION_PANEL_NAMESPACE)
  const localized = <P extends object>(Component: (props: P) => ReactNode): (props: P) => ReactNode => {
    function Localized(props: P): ReactNode {
      return createElement(Provider, { children: createElement(Component, props) })
    }
    return Localized
  }
  registerOntologyFlowFocus(ctx)
  const turnMessages = new TurnMessageStore()
  ctx.slots.inject('conversation.hero.frame', () => ctx.slots.register({
    name: 'conversation.hero.frame', id: 'hangyu-conversation-banner',
    inject: () => ({ hooks: { turnMessages: turnMessages.source } }),
  }, localized(ConversationBanner)))
  ctx.slots.inject('conversation.view', () => ctx.slots.register({
    name: 'conversation.view', id: 'ontology-flow', order: 35, label: () => t('conversation.view.label'),
  }, localized(OntologyFlowView)))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'ontology-mention', order: 20,
    inject: (sessionId) => {
      ctx.uiConversation.binding(sessionId).activate('chat')
      return {
        requestViewOpen: (view: string, focus: OntologyNodeFocus) =>
          ctx.uiConversation.requestViewOpen(sessionId, view, focus),
        publishTurnMessages: (messages: readonly MentionMessage[]) => { turnMessages.publish(sessionId, messages) },
        clearTurnMessages: () => { turnMessages.clear(sessionId) },
      }
    },
  }, localized(OntologyMentionDock)))
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id, kind, title: () => t('panel.tab.title'), fixedWidth: 355,
    guide: [{
      id: 'open', order: 15, title: () => t('panel.tab.title'), description: () => t('panel.guide.description'),
    }],
  }), 'yuanshu-session-panel: tab')
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab', key: id,
    inject: sessionId => ({
      hooks: { ...panelSources(ctx.sessions, sessionId, t) },
      openOntologyFlow: (flowTitle: string, nodeName: string) => {
        ctx.uiConversation.requestViewOpen(sessionId, ONTOLOGY_FLOW_VIEW_ID, {
          kind: ONTOLOGY_NODE_FOCUS_KIND, flowTitle, nodeId: '', nodeName,
        })
      },
    }),
  }, localized(Container)))
  ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab.title', key: id,
  }, localized(PanelTabTitle)))
  ctx.effect(() => {
    let previousSession: SessionId | undefined
    let previousPanel: string | null | undefined
    let frame: number | undefined
    const reveal = () => {
      const sessionId = ctx.sidebarRight.mounted.getSnapshot()
      if (!sessionId || ctx.layout.panelInfo.getSnapshot().activePanelId !== null) return
      if (!window.matchMedia('(min-width: 1100px)').matches) return
      // 用户主动打开过其他右栏内容时不抢占；运行面板自身或引导页不算其他内容。
      const tabs = ctx.sidebarRight.tabsIn(sessionId)
      if (tabs.some(tab => tab.kind !== 'guide' && tab.kind !== kind)) return
      if (ctx.sidebarRight.isExpanded() && tabs.some(tab => tab.kind === kind)) return
      ctx.sidebarRight.openTabIn(sessionId, kind)
    }
    const scheduleReveal = () => {
      if (typeof requestAnimationFrame === 'undefined' || frame !== undefined) return
      frame = requestAnimationFrame(() => {
        frame = undefined
        reveal()
      })
    }
    /** 仅在进入对话视图或切换会话时默认展开，右栏收起造成的布局更新不重新打开。 */
    const sync = () => {
      const sessionId = ctx.sidebarRight.mounted.getSnapshot()
      const activePanel = ctx.layout.panelInfo.getSnapshot().activePanelId
      const enteredConversation = activePanel === null && (previousPanel !== null || sessionId !== previousSession)
      previousSession = sessionId
      previousPanel = activePanel
      if (enteredConversation) {
        reveal()
        // 会话座位在首次渲染时才采用右栏布局；下一帧重试一次，避免新会话漏开运行面板。
        scheduleReveal()
      }
    }
    const stopSession = ctx.sidebarRight.mounted.subscribe(sync)
    const stopPanel = ctx.layout.panelInfo.subscribe(sync)
    previousSession = ctx.sidebarRight.mounted.getSnapshot()
    previousPanel = ctx.layout.panelInfo.getSnapshot().activePanelId
    if (previousPanel === null) {
      reveal()
      scheduleReveal()
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      stopSession()
      stopPanel()
    }
  }, 'yuanshu-session-panel: default open')
}
