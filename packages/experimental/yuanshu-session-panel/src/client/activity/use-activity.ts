/** 将模拟演示绑定到当前面板的会话生命周期，无网络或业务写入。 */
import { useEffect, useMemo, useState } from 'react'
import type { EnterpriseGraph } from '../ontology/model.ts'
import { loadEnterpriseGraph } from '../ontology/source.ts'
import type { OntologyActivity } from './model.ts'
import { activityTiming, activityViewModel } from './viewmodel.ts'

/** 会话运行时播放演示，停止后保留最后阶段，卸载时释放计时器。 */
export function useActivity(running: boolean): OntologyActivity {
  const [index, setIndex] = useState<number>()
  const [graph, setGraph] = useState<EnterpriseGraph>()
  useEffect(() => {
    if (!running) return
    setIndex(0)
    const timers = Array.from({ length: activityTiming.stageCount - 1 }, (_, offset) => {
      const stage = offset + 1
      return window.setTimeout(() => { setIndex(stage) }, stage * activityTiming.stepMs)
    })
    return () => { for (const timer of timers) window.clearTimeout(timer) }
  }, [running])

  const started = running || index !== undefined
  useEffect(() => {
    if (!started) return
    let disposed = false
    void loadEnterpriseGraph().then((value) => {
      if (!disposed) setGraph(value)
    }, () => {
      // 投影暂不可用时保留未知计数，SOP 演示仍可继续。
    })
    return () => { disposed = true }
  }, [started])

  return useMemo(() => activityViewModel(index, running, graph), [index, running, graph])
}
