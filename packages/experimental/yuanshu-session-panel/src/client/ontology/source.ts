/** 按需加载由企业 OWL 导出的只读投影，不请求远程接口。 */
import type { Category, EnterpriseGraph } from './model.ts'

function isCategory(value: string): value is Category {
  return value === 'process' || value === 'object' || value === 'state'
}

/** 加载随航宇面板分发的已索引图谱。 */
export async function loadEnterpriseGraph(): Promise<EnterpriseGraph> {
  const { default: { title, nodes, edges } } = await import('./ontology-data.ts')
  return {
    title, edges,
    nodes: nodes.map((node) => {
      if (!isCategory(node.category)) throw new Error('无效的本体节点类型')
      return { ...node, category: node.category }
    }),
  }
}
