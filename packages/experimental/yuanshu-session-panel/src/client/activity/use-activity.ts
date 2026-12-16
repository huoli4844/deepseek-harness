/** 将模拟智能体阶段与实际本体触发绑定到当前面板的会话生命周期，无业务写入。 */
import { useEffect, useMemo, useState } from 'react'
import type { EnterpriseGraph } from '../ontology/model.ts'
import { loadEnterpriseGraph } from '../ontology/source.ts'
import type { MentionMessage } from '../ontology-flow/mentions.ts'
import type { OntologyFlow } from '../ontology-flow/model.ts'
import { loadOntologyFlows } from '../ontology-flow/source.ts'
import type { OntologyActivity } from './model.ts'
import { activityTiming, activityViewModel } from './viewmodel.ts'

const EMPTY_MESSAGES: readonly MentionMessage[] = []

/** 会话运行时播放模拟智能体阶段，同时读取实际本体流程与当前轮次命中，卸载时释放计时器与请求。 */
export function useActivity(
  running: boolean, messages: readonly MentionMessage[] = EMPTY_MESSAGES,
): OntologyActivity {
  const [index, setIndex] = useState<number>()
  const [graph, setGraph] = useState<EnterpriseGraph>()
  const [flows, setFlows] = useState<readonly OntologyFlow[]>()
  useEffect(() => {
    if (!running) return
    setIndex(0)
    const timers = Array.from({ length: activityTiming.stageCount - 1 }, (_, offset) => {
      const stage = offset + 1
      return window.setTimeout(() => { setIndex(stage) }, stage * activityTiming.stepMs)
    })
    return () => { for (const timer of timers) window.clearTimeout(timer) }
  }, [running])

  useEffect(() => {
    const controller = new AbortController()
    let disposed = false
    void loadOntologyFlows(controller.signal).then((value) => {
      if (!disposed) setFlows(value)
    }, () => {
      // 流程目录不可用时保持未知数量，不显示占位数据。
    })
    return () => { disposed = true; controller.abort() }
  }, [])

  const started = running || index !== undefined
  const needsGraph = started || messages.length > 0
  useEffect(() => {
    if (!needsGraph) return
    let disposed = false
    void loadEnterpriseGraph().then((value) => {
      if (!disposed) setGraph(value)
    }, () => {
      // 投影暂不可用时保留未知高亮，流程信息仍可继续。
    })
    return () => { disposed = true }
  }, [needsGraph])

  return useMemo(() => activityViewModel(index, running, graph, flows, messages),
    [index, running, graph, flows, messages])
}
