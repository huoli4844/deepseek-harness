/** 工作区控件工厂：复用工作台原有弹窗和原生列表，不持有会话或执行业务操作。 */
import type { Context } from '@deepseek-ai/cordis'
import type { FactoryComponentPropsOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { RailWorkspaceTree } from './RailWorkspaceTree.tsx'
import { useContext } from 'react'
import { WorkbenchAppearanceContext } from './workbench-appearance.ts'
import appearance from './workbench-appearance.module.css'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotFactoryMap {
    /** 工作台与航宇共用的工作区和会话选择入口。 */
    'yuanshu.workspace-control': {
      scope: 'root'
      props: {
        readonly currentSessionId?: SessionId | undefined
        readonly openSession: (id: SessionId) => Promise<void>
        readonly createSession: (id: WorkspaceId) => Promise<void>
      }
      locale: 'yuanshu.workbench'
    }
  }
}

function SharedWorkspaceControl(props: FactoryComponentPropsOf<'yuanshu.workspace-control'>) {
  const workspaces = props.useWorkspaces(value => value)
  const inherited = useContext(WorkbenchAppearanceContext)
  const theme = inherited || appearance.theme || ''
  return <WorkbenchAppearanceContext.Provider value={theme}><div className={theme}>
    <RailWorkspaceTree t={props.t} workspaces={workspaces} currentSessionId={props.currentSessionId}
      openSession={props.openSession} createSession={props.createSession} renderFactorySlot={props.renderFactorySlot} />
  </div></WorkbenchAppearanceContext.Provider>
}

/** 向其他元枢页面开放同一原生工作区控件，生命周期由注册服务管理。 */
export function registerSharedWorkspaceControl(ctx: Context): void {
  ctx.slots.registerFactory({ name: 'yuanshu.workspace-control', scope: 'root', locale: 'yuanshu.workbench' }, SharedWorkspaceControl)
}
