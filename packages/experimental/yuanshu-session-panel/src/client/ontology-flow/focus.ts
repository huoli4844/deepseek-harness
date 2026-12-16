/** 本体决策流程焦点协议：声明从对话跳转到指定流程并高亮节点的一次性聚焦请求。 */
import type { Context } from '@deepseek-ai/cordis'
import type {
  ConversationFocusMap, ConversationViewDefinition, ConversationViewNode,
} from '@deepseek-ai/dsh-client-ui-conversation/client'

/** 本体决策流程的对话视图标识。 */
export const ONTOLOGY_FLOW_VIEW_ID = 'ontology-flow'
/** 本体流程节点的聚焦请求种类。 */
export const ONTOLOGY_NODE_FOCUS_KIND = 'ontology-flow-node'

/** 一次本体节点聚焦的目标流程、节点标识与节点名称。 */
export type OntologyNodeFocus = {
  readonly kind: typeof ONTOLOGY_NODE_FOCUS_KIND
} & ConversationFocusMap['ontology-flow-node']

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ConversationFocusMap {
    /** 本体流程中的单个节点：跳到该节点所在流程并高亮节点；字段均为可序列化字符串。 */
    'ontology-flow-node': {
      readonly flowTitle: string
      readonly nodeId: string
      readonly nodeName: string
    }
  }
}

const ontologyFlowViewDefinition: ConversationViewDefinition<ConversationViewNode, null> = {
  target: ONTOLOGY_FLOW_VIEW_ID,
  accepts: [ONTOLOGY_NODE_FOCUS_KIND],
  create: () => ({ empty: null, replace: () => null, apply: () => null }),
}

/**
 * 注册本体决策流程的聚焦能力，让对话外壳接受并传递该视图的聚焦请求。
 * @param ctx - 客户端插件上下文。
 */
export function registerOntologyFlowFocus(ctx: Context): void {
  ctx.effect(() => ctx.uiConversation.views.register(ontologyFlowViewDefinition), 'yuanshu-session-panel: ontology focus')
}
