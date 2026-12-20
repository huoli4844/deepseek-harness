/** 面板容器：通过插槽注入的独立订阅构建视图模型，会话数据不做业务计算；流程索引开关状态在此持有。 */
import { useCallback, useEffect, useState } from 'react'
import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { SessionListState, SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ConversationSnapshot } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ActivityTrajectorySelector } from './activity/model.ts'
import { useChatTurnMessages } from './ontology-flow/use-chat-turn-messages.ts'
import { readFlowFilesToggle, writeFlowFilesToggle } from './flow-source.ts'
import { Panel } from './Panel.tsx'
import { panelViewModel } from './viewmodel.ts'

/** 插槽将宿主数据源绑定成只读 Hook。 */
export interface PanelProps {
  readonly useSession: SnapshotSelectorHook<SessionSnapshot>
  readonly useCatalog: SnapshotSelectorHook<SessionListState>
  readonly useTodos: SnapshotSelectorHook<unknown>
  readonly useModel: SnapshotSelectorHook<unknown>
  readonly usePressure: SnapshotSelectorHook<unknown>
  readonly useConversation?: SnapshotSelectorHook<ConversationSnapshot> | undefined
  readonly useTrajectory?: ActivityTrajectorySelector | undefined
  readonly openOntologyFlow?: ((flowTitle: string, nodeName: string) => void) | undefined
}

/** 跟随插槽所属会话更新面板，订阅由宿主随视图卸载释放。 */
export function Container({
  useSession, useCatalog, useTodos, useModel, usePressure, useConversation, useTrajectory, openOntologyFlow,
}: PanelProps) {
  const t = useLocaleText()
  const session = useSession(value => value)
  const turnMessages = useChatTurnMessages(useConversation)
  const catalog = useCatalog(value => value)
  const todos = useTodos(value => value)
  const model = useModel(value => value)
  const context = usePressure(value => value)
  const [flowFiles, setFlowFiles] = useState(false)
  useEffect(() => {
    let mounted = true
    void readFlowFilesToggle().then((value) => {
      if (mounted && value !== undefined) setFlowFiles(value)
    })
    return () => { mounted = false }
  }, [])
  const changeFlowFiles = useCallback((enabled: boolean) => {
    const previous = flowFiles
    setFlowFiles(enabled)
    void writeFlowFilesToggle(enabled).then((value) => {
      // 宿主未确认时回退到选择前，界面不误报已开启或已关闭；确认后以宿主状态为准。
      setFlowFiles(value ?? previous)
    })
  }, [flowFiles])
  return <Panel value={panelViewModel(session, catalog, todos, model, context, t)}
    turnMessages={turnMessages} useTrajectory={useTrajectory} flowFilesEnabled={flowFiles}
    onFlowFilesChange={changeFlowFiles} onOpenOntologyFlow={openOntologyFlow} />
}
