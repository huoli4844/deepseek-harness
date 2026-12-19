/** 待办事项 Harness 面板注册。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconChecklistOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { Panel } from './panel.tsx'
import { fetchTodoSnapshot, isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
export const inject = ['slots', 'layout']
function Icon(props: SidebarPanelIconOwnerProps) { return createElement(IconChecklistOutlineRegular, { size: props.size }) }
export function apply(ctx: Context): void {
  if (isHangyuTenant()) return
  const id = 'yuanshu-my-tasks' as MainPanelId
  ctx.inject(['yuanshuAssistant'], (scope) => {
    const source = scope.yuanshuAssistant.reminders.source
    scope.effect(() => {
      source.set({ read: fetchTodoSnapshot, open: () => { ctx.layout.selectPanel(id) } })
      return () => { source.set(undefined) }
    })
  })
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, Panel))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id, order: 15, label: () => '任务与待办' }, Icon))
  })
}
