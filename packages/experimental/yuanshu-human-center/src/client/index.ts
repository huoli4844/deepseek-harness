/** 人力中心 Harness 面板注册。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconUsersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { Panel } from './panel.tsx'
import { createHumanMyWorkContribution } from './modules/human-center/human-my-work.ts'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
export const inject = ['slots', 'layout']
function Icon(props: SidebarPanelIconOwnerProps) { return createElement(IconUsersOutlineRegular, { size: props.size }) }
export function apply(ctx: Context): void {
  if (isHangyuTenant()) return
  const id = 'yuanshu-human-center' as MainPanelId
  const HumanPanel = () => createElement(Panel, {
    onAskAssistant: (prompt: string) => { ctx.get('yuanshuAssistant')?.request(prompt, 'hr') },
  })
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, HumanPanel))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id, order: 23, label: () => '人力工作台' }, Icon))
  })
  ctx.inject(['yuanshuMyWorkContributions'], (scope) => {
    scope.effect(() => scope.yuanshuMyWorkContributions.register({
      id: 'human-pending',
      title: '人力待办',
      placement: 'main',
      order: 24,
      items: createHumanMyWorkContribution(),
    }))
  })
}
