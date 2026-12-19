/** 财务中心 Harness 面板注册。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconCompareSplitOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { Panel } from './panel.tsx'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
export const inject = ['slots', 'layout']
function Icon(props: SidebarPanelIconOwnerProps) { return createElement(IconCompareSplitOutlineRegular, { size: props.size }) }
export function apply(ctx: Context): void {
  if (isHangyuTenant()) return
  const id = 'yuanshu-finance-center' as MainPanelId
  const FinancePanel = () => createElement(Panel, {
    onAskAssistant: (prompt: string) => { ctx.get('yuanshuAssistant')?.request(prompt, 'finance') },
  })
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, FinancePanel))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id, group: { id: 'yuanshu-business-center', label: '业务工作台' }, order: 22, label: () => '财务工作台' }, Icon))
  })
}
