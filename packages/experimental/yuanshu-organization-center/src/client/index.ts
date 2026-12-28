/** 组织架构独立插件入口：注册 Harness 主面板与侧栏入口，只读展示组织架构与人员属性。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconUsersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { OrganizationPanel } from './OrganizationPanel.tsx'

/** 注册主面板与侧栏入口所需服务。 */
export const inject = ['slots', 'layout']

/** 组织架构侧栏图标。 */
function OrganizationIcon(props: SidebarPanelIconOwnerProps) {
  return createElement(IconUsersOutlineRegular, { size: props.size })
}

/**
 * 注册组织架构主面板与侧栏入口，卸载时由 Cordis 释放。
 * @param ctx - 提供插槽与布局导航服务的客户端上下文。
 */
export function apply(ctx: Context): void {
  const id = 'yuanshu-organization-center' as MainPanelId
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, () => createElement(OrganizationPanel)))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist',
      id,
      order: 16,
      label: () => '组织架构',
    }, OrganizationIcon))
  })
}
