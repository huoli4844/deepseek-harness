/** 将实际本体触发与智能体调用绑定到当前面板的会话生命周期，无业务写入。 */
import { useEffect, useMemo, useState } from 'react'
import type { EnterpriseGraph } from '../ontology/model.ts'
import { loadEnterpriseGraph } from '../ontology/source.ts'
import type { MentionMessage } from '../ontology-flow/mentions.ts'
import type { OntologyFlow } from '../ontology-flow/model.ts'
import { loadOntologyFlows } from '../ontology-flow/source.ts'
import { ontologyTextTranslator } from '../ontology-flow/ontology-i18n.ts'
import { countInvokedAgents } from './agent-count.ts'
import type { ActivityTrajectorySelector, OntologyActivity } from './model.ts'
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'
import { activityViewModel } from './viewmodel.ts'

const EMPTY_MESSAGES: readonly MentionMessage[] = []
const EMPTY_TRAJECTORY: ActivityTrajectorySelector = selector => selector({})

/**
 * 订阅当前轮次的轨迹与本体流程，卸载时释放请求。
 * @param running - 会话是否正在运行。
 * @param messages - 当前轮次对话文本。
 * @param useTrajectory - 宿主标准轨迹选择器 Hook；缺省时智能体数量保持 1 个。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @param localeId - 当前语言标识，用于语言切换后重新计算指标文案。
 * @returns 面板活动快照。
 */
export function useActivity(
  running: boolean, messages: readonly MentionMessage[] = EMPTY_MESSAGES,
  useTrajectory?: ActivityTrajectorySelector,
  t: SessionPanelText = defaultSessionPanelText, localeId = '',
): OntologyActivity {
  const readTrajectory = useTrajectory ?? EMPTY_TRAJECTORY
  const agentCount = readTrajectory(countInvokedAgents)
  const [graph, setGraph] = useState<EnterpriseGraph>()
  const [flows, setFlows] = useState<readonly OntologyFlow[]>()
  useEffect(() => {
    const controller = new AbortController()
    let disposed = false
    const translate = ontologyTextTranslator(localeId)
    void loadOntologyFlows(controller.signal, t, translate).then((value) => {
      if (!disposed) setFlows(value)
    }, () => {
      // 流程目录不可用时保持未知数量，不显示占位数据。
    })
    return () => { disposed = true; controller.abort() }
  }, [localeId, t])

  const needsGraph = running || messages.length > 0 || agentCount > 1
  useEffect(() => {
    if (!needsGraph) return
    let disposed = false
    void loadEnterpriseGraph(t, ontologyTextTranslator(localeId)).then((value) => {
      if (!disposed) setGraph(value)
    }, () => {
      // 投影暂不可用时保留未知高亮，流程信息仍可继续。
    })
    return () => { disposed = true }
  }, [needsGraph, localeId, t])

  return useMemo(() => activityViewModel(running, graph, flows, messages, agentCount, t),
    [running, graph, flows, messages, agentCount, t, localeId])
}
