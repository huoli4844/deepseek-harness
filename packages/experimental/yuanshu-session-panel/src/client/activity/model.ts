/** 定义本轮模拟展示数据，不依赖 React、宿主会话或网络。 */

/** 面板与图谱共享的一次模拟活动快照。 */
export interface OntologyActivity {
  readonly phase: 'idle' | 'running' | 'settled'
  readonly activeNodes: ReadonlySet<number> | undefined
  readonly metrics: readonly string[]
  readonly processes: readonly { readonly code: string; readonly label: string }[]
  readonly path: readonly string[]
}
