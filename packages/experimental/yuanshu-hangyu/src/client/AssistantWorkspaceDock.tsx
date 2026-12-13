/** 将工作区选择放入原生输入框上方；只传递会话导航数据，复用工作台的控件工厂。 */
import { createContext, useContext } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './hangyu-assistant.module.css'

/** 当前浮窗的导航数据，不包含组件或宿主服务。 */
export interface AssistantWorkspaceNavigation {
  readonly currentSessionId?: SessionId | undefined
  readonly openSession: (id: SessionId) => Promise<void>
  readonly createSession: (id: WorkspaceId) => Promise<void>
}

/** 仅航宇浮窗提供导航上下文，其它会话不显示航宇控件。 */
export const AssistantWorkspaceNavigationContext = createContext<AssistantWorkspaceNavigation | null>(null)

/** 与元枢工作台相同：工作区入口位于原生输入卡片上方右侧。 */
export function AssistantWorkspaceDock({ renderFactorySlot }: PropsRenderFactories) {
  const navigation = useContext(AssistantWorkspaceNavigationContext)
  return navigation === null ? null : <div className={css.workspaceDock}>
    {renderFactorySlot('yuanshu.workspace-control', navigation)}
  </div>
}
