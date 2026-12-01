/** 原生侧栏入口仅传递尺寸与滚动席位，列表及全部操作由共享工厂维护。 */
import type { PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'

/** 将侧栏拥有的展开和滚动能力交给原生列表工厂，不重建数据或操作。 */
export function WorkspaceBrowserEntry({ wide, expandSidebar, useSectionScroller, renderFactorySlot }:
PropsRuntime<'sidebar.workspaces'> & PropsRenderFactories) {
  return renderFactorySlot('workspace.browser', { wide, expandSidebar, useSectionScroller })
}
