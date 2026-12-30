/** 物资中心 Harness 面板注册。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconChecklistOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { Panel } from './panel.tsx'
import { createMaterialMyWorkContribution } from './modules/material-center/material-my-work.ts'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
export const inject = ['slots', 'layout']
function Icon(props: SidebarPanelIconOwnerProps) { return createElement(IconChecklistOutlineRegular, { size: props.size }) }
export function apply(ctx: Context): void {
  if (isHangyuTenant()) return
  const id = 'yuanshu-material-center' as MainPanelId
  // 助手请求按物资会话角色打开全局问答浮窗，不直接执行任何物资写操作。
  const MaterialPanel = () => createElement(Panel, {
    onAskAssistant: (prompt: string) => { ctx.get('yuanshuAssistant')?.request(prompt, 'material') },
  })
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, MaterialPanel))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id, order: 20, label: () => '物资工作台' }, Icon))
  })
  ctx.inject(['yuanshuMyWorkContributions'], (scope) => {
    scope.effect(() => scope.yuanshuMyWorkContributions.register({
      id: 'material-pending',
      title: '物资待办',
      placement: 'main',
      order: 22,
      items: createMaterialMyWorkContribution(),
    }))
  })
}
