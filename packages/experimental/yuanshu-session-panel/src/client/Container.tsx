/** 面板容器：通过插槽注入的独立订阅构建视图模型，不承担业务计算和网络访问。 */
import type { SessionListState, SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Panel } from './Panel.tsx'
import { panelViewModel } from './viewmodel.ts'

/** 插槽将宿主数据源绑定成只读 Hook。 */
export interface PanelProps {
  readonly useSession: SnapshotSelectorHook<SessionSnapshot>
  readonly useCatalog: SnapshotSelectorHook<SessionListState>
  readonly useTodos: SnapshotSelectorHook<unknown>
  readonly useModel: SnapshotSelectorHook<unknown>
  readonly usePressure: SnapshotSelectorHook<unknown>
}

/** 跟随插槽所属会话更新面板，订阅由宿主随视图卸载释放。 */
export function Container({ useSession, useCatalog, useTodos, useModel, usePressure }: PanelProps) {
  const session = useSession(value => value)
  const catalog = useCatalog(value => value)
  const todos = useTodos(value => value)
  const model = useModel(value => value)
  const context = usePressure(value => value)
  return <Panel value={panelViewModel(session, catalog, todos, model, context)} />
}
