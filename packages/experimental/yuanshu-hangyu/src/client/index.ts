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
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 航宇面板在侧栏显示的名称。 */
    'yuanshu.hangyu': 'panel'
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
  const assistant = createAssistantActions(ctx)
  const destination = createSnapshotStore<string | undefined>(undefined)
  const deliveryDestination = createSnapshotStore<string | undefined>(undefined)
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
  ctx.effect(() => ctx.locale.register('yuanshu.hangyu', {
    en: { panel: '运营监控中心' }, zh: { panel: '运营监控中心' },
  }), 'yuanshu-hangyu: locale')
  ctx.effect(function* () {
    yield ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
      name: 'conversation.input.dock', id: 'hangyu-workspace-control', order: 100,
    }, AssistantWorkspaceDock))
    yield ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
      name: 'conversation.input.overlay', id: 'hangyu-session-binding',
    }, ConversationSessionBinding))
    yield ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
      name: 'conversation.composer.dock', id: 'hangyu-trajectory-bridge', order: 101,
    }, ProcessDock as never))
    yield ctx.slots.inject('yuanshu.hangyu.conversation', () => ctx.slots.register({
      name: 'yuanshu.hangyu.conversation',
    }, AssistantConversation))
    yield ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay', id: 'yuanshu-hangyu-assistant',
      children: { 'yuanshu.hangyu.assistant': { kind: 'single', scope: 'global' } },
    }, AssistantOverlay))
    yield ctx.slots.inject('yuanshu.hangyu.assistant', () => ctx.slots.register({
      name: 'yuanshu.hangyu.assistant',
      children: { 'yuanshu.hangyu.conversation': { kind: 'single', scope: 'session' } },
      inject: () => assistant,
    }, HangyuAssistant))
    yield ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main', key: id, locale: 'yuanshu.hangyu',
      inject: () => ({ hooks: { destination }, onReturn: () => { ctx.layout.selectPanel(null) } }),
    }, OperationsMonitorCenter))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist', id, order: 16, locale: 'yuanshu.hangyu', label: () => '运营监控中心',
    }, HangyuIcon))
  })
  registerBusinessPanels(ctx, deliveryDestination)
}
