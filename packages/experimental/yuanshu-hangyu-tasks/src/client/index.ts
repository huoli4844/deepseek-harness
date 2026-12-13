/** 航宇待办客户端插件入口；只为航宇智造注册独立一级菜单。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconChecklistOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { Container } from './Container.tsx'
import { startHangyuTodoReminders } from './reminders.ts'
import { fetchHangyuSnapshot } from './source.ts'

/** 本插件导航标识。 */
const id = 'yuanshu-hangyu-tasks' as MainPanelId

/** 客户端服务由 Harness 与元枢基础包提供。 */
export const inject = ['slots', 'layout']

function Icon(props: SidebarPanelIconOwnerProps) {
  return createElement(IconChecklistOutlineRegular, { size: props.size })
}

/** 仅航宇智造租户显示航宇待办入口。 */
export function apply(ctx: Context): void {
  if (!isHangyuTenant()) return
  ctx.inject(['yuanshuAssistant'], (scope) => {
    const { source, preferences } = scope.yuanshuAssistant.reminders
    scope.effect(() => {
      source.set({ read: fetchHangyuSnapshot, open: () => { ctx.layout.selectPanel(id) } })
      const stop = startHangyuTodoReminders(() => preferences.getSnapshot()?.enabled !== false)
      return () => { stop(); source.set(undefined) }
    })
  })
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, Container))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist', id, order: 15, label: () => '待办事项',
    }, Icon))
  })
}
