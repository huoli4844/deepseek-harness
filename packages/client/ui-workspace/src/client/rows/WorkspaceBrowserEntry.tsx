/** 原生侧栏入口仅传递尺寸与滚动席位，列表及全部操作由共享工厂维护。 */
import type { PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'

/**
 * 将侧栏状态和滚动能力交给共享的工作区列表工厂。
 * @param props - 侧栏布局、展开操作、滚动钩子和工厂渲染方法。
 * @returns 当前侧栏中的工作区列表。
 */
export function WorkspaceBrowserEntry({ wide, collapsed, expandSidebar, useSectionScroller, renderFactorySlot }:
PropsRuntime<'sidebar.workspaces'> & PropsRenderFactories) {
  return renderFactorySlot('workspace.browser', { wide, collapsed, expandSidebar, useSectionScroller })
}
