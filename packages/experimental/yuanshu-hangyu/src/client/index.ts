/** 航宇插件客户端入口：向 DSH 注册主面板和侧栏入口。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconLayersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { createElement } from 'react'
import { AssistantOverlay } from './AssistantOverlay.tsx'
import { HangyuAssistant } from './HangyuAssistant.tsx'
import { AssistantConversation } from './AssistantConversation.tsx'
import { ConversationSessionBinding } from './ConversationSessionBinding.tsx'
import { createAssistantActions } from './assistant-source.ts'
import { AssistantWorkspaceDock } from './AssistantWorkspaceDock.tsx'
import { ProcessDock } from './process-bridge.tsx'
import { HANGYU_DELIVERY_PANEL_ID, registerBusinessPanels } from './business-panel-registration.ts'
import { OperationsMonitorCenter } from './operations-monitor/OperationsMonitorCenter.tsx'
import { createLocaleScope, isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { en, zh } from './locales.ts'
import { withLocaleScope } from './locale-scope.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 航宇插件全部可见文案。 */
    'yuanshu.hangyu': keyof typeof en
  }
  interface SlotMap {
    /** 航宇全页面共用的浮动问答容器。 */
    'yuanshu.hangyu.assistant': { kind: 'single'; scope: 'global' }
    /** 指定工作区原生会话内容。 */
    'yuanshu.hangyu.conversation': { kind: 'single'; scope: 'session' }
  }
}

/** 注册面板所需的 DSH 客户端服务。 */
export const inject = ['slots', 'locale', 'layout', 'sessions', 'workspaces', 'conversation']

/** 航宇侧栏图标。 */
function HangyuIcon(props: SidebarPanelIconOwnerProps) {
  return createElement(IconLayersOutlineRegular, { size: props.size })
}

/** 将航宇演示面板挂入 DSH 主区及侧栏。 */
export function apply(ctx: Context): void {
  if (!isHangyuTenant()) return
  ctx.effect(() => {
    const root = document.documentElement
    root.setAttribute('data-hangyu-workbench', '')
    return () => { root.removeAttribute('data-hangyu-workbench') }
  }, 'yuanshu-hangyu: workbench appearance')
  const id = 'yuanshu-hangyu' as MainPanelId
  const scope = createLocaleScope(ctx.locale, 'yuanshu.hangyu')
  const assistant = createAssistantActions(ctx)
  const destination = createSnapshotStore<string | undefined>(undefined)
  const deliveryDestination = createSnapshotStore<string | undefined>(undefined)
  const ScopedConversationSessionBinding = withLocaleScope(scope, ConversationSessionBinding)
  const ScopedAssistantWorkspaceDock = withLocaleScope(scope, AssistantWorkspaceDock)
  const ScopedProcessDock = withLocaleScope(scope, ProcessDock)
  const ScopedAssistantConversation = withLocaleScope(scope, AssistantConversation)
  const ScopedAssistantOverlay = withLocaleScope(scope, AssistantOverlay)
  const ScopedHangyuAssistant = withLocaleScope(scope, HangyuAssistant)
  const ScopedOperationsMonitorCenter = withLocaleScope(scope, OperationsMonitorCenter)
  ctx.effect(() => {
    let revision = 0
    const navigate = (event: Event) => {
      if (!(event instanceof CustomEvent)) return
      const target: unknown = event.detail
      if (target !== 'analysis' && target !== 'overview' && target !== 'risk') return
      if (target === 'analysis') {
        destination.set(`${target}:${++revision}`)
        ctx.layout.selectPanel(id)
        return
      }
      deliveryDestination.set(`${target}:${++revision}`)
      ctx.layout.selectPanel(HANGYU_DELIVERY_PANEL_ID)
    }
    window.addEventListener('yuanshu-operations-navigate', navigate)
    const stopPanelWatch = ctx.layout.panelInfo.subscribe(() => {
      if (ctx.layout.panelInfo.getSnapshot().activePanelId !== id) destination.set(undefined)
    })
    return () => {
      window.removeEventListener('yuanshu-operations-navigate', navigate)
      stopPanelWatch()
    }
  }, 'yuanshu-hangyu: operations navigation')
  ctx.effect(() => ctx.locale.register('yuanshu.hangyu', { en, zh }), 'yuanshu-hangyu: locale')
  ctx.effect(function* () {
    yield ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
      name: 'conversation.input.dock', id: 'hangyu-workspace-control', order: 100,
    }, ScopedAssistantWorkspaceDock))
    yield ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
      name: 'conversation.input.overlay', id: 'hangyu-session-binding',
    }, ScopedConversationSessionBinding))
    yield ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
      name: 'conversation.composer.dock', id: 'hangyu-trajectory-bridge', order: 101,
    }, ScopedProcessDock as never))
    yield ctx.slots.inject('yuanshu.hangyu.conversation', () => ctx.slots.register({
      name: 'yuanshu.hangyu.conversation',
    }, ScopedAssistantConversation))
    yield ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay', id: 'yuanshu-hangyu-assistant',
      children: { 'yuanshu.hangyu.assistant': { kind: 'single', scope: 'global' } },
    }, ScopedAssistantOverlay))
    yield ctx.slots.inject('yuanshu.hangyu.assistant', () => ctx.slots.register({
      name: 'yuanshu.hangyu.assistant',
      children: { 'yuanshu.hangyu.conversation': { kind: 'single', scope: 'session' } },
      inject: () => assistant,
    }, ScopedHangyuAssistant))
    yield ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main', key: id, locale: 'yuanshu.hangyu',
      inject: () => ({ hooks: { destination }, onReturn: () => { ctx.layout.selectPanel(null) } }),
    }, ScopedOperationsMonitorCenter))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist', id, order: 16, locale: 'yuanshu.hangyu', label: () => scope.t('panel.operations'),
    }, HangyuIcon))
  })
  registerBusinessPanels(ctx, deliveryDestination, scope)
}
