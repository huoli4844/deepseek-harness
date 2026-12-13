/** 工程日历入口；使用宿主页面与侧栏契约，不自动切换页面或启动轮询。 */
import type { Context } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import { IconClockOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { Panel } from './Panel.tsx'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
/** 注册原生主面板所需服务。 */
export const inject = ['slots', 'layout']
function Icon(props: SidebarPanelIconOwnerProps) { return createElement(IconClockOutlineRegular, { size: props.size }) }
/** 插件卸载时由 Cordis 移除注册。 */
export function apply(ctx: Context): void {
  if (isHangyuTenant()) return
  const id = 'yuanshu-engineering-calendar' as MainPanelId
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, Panel))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist', id, order: 19, label: () => '工程日历',
    }, Icon))
  })
}
