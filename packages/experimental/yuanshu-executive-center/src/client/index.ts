/**
 * 经营工作台 Harness 面板注册。
 *
 * 主面板复用宿主插槽与布局导航服务；不新增写路由或白名单，助手请求按 executive 角色隔离会话。
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconGaugeOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { Panel } from './Panel.tsx'
import { createExecutiveMyWorkContribution } from './executive-my-work.ts'
import type { ExecutivePanelId } from './model.ts'

/** 注册主面板与侧栏入口所需服务。 */
export const inject = ['slots', 'layout']

/** 侧栏图标沿用宿主本地图标组件。 */
function Icon(props: SidebarPanelIconOwnerProps) {
  return createElement(IconGaugeOutlineRegular, { size: props.size })
}

/**
 * 注册经营工作台一级主面板与侧栏入口，卸载时由 Cordis 释放。
 * @param ctx - 提供插槽、布局与助手服务的客户端上下文。
 */
export function apply(ctx: Context): void {
  if (isHangyuTenant()) return
  const id = 'yuanshu-executive-center' as MainPanelId
  const ExecutivePanel = () => createElement(Panel, {
    onAskAssistant: (prompt: string) => { ctx.get('yuanshuAssistant')?.request(prompt, 'executive') },
    onOpenWorkbench: (panelId: ExecutivePanelId) => {
      try {
        ctx.layout.selectPanel(panelId as MainPanelId)
        return true
      } catch (error) {
        // 目标面板未在当前租户注册时由页面显示说明，不中断当前工作台。
        console.warn('[yuanshu] executive center open workbench failed', error instanceof Error ? error.name : 'unknown error')
        return false
      }
    },
  })
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, ExecutivePanel))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist',
      id,
      order: 25,
      label: () => '经营工作台',
    }, Icon))
  })
  ctx.inject(['yuanshuMyWorkContributions'], (scope) => {
    scope.effect(() => scope.yuanshuMyWorkContributions.register({
      id: 'executive-approvals',
      title: '审批待办',
      placement: 'main',
      order: 26,
      items: createExecutiveMyWorkContribution(),
    }))
  })
}
