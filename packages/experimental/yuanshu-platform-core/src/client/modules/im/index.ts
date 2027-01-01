/** 把员工聊天注册在工作台一级导航，生命周期由宿主控制，不接入助手工具。 */
import type { Context } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconNewChatOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { ChatPanel } from './ChatPanel.tsx'

function ChatIcon(props: SidebarPanelIconOwnerProps) {
  return createElement(IconNewChatOutlineRegular, { size: props.size })
}

/**
 * 卸载时同步撤销面板与导航。
 * @param ctx - 工作台提供的客户端插槽和生命周期上下文。
 */
export function registerChatPanel(ctx: Context): void {
  const id = 'yuanshu-im' as MainPanelId
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id },
      // 桌面端的 fileActions 让聊天附件可静默落盘到配置的聊天文件夹；directoryPicker 提供原生选目录；Web 端选目录会失败并回落手输。
      props => createElement(ChatPanel, { ...props, fileActions: ctx.get('fileActions'),
        pickDirectory: ctx.remote.directoryPicker })))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist', id, order: 45, label: () => '即时聊天',
    }, ChatIcon))
  })
}
