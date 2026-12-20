/** 按需加载由企业 OWL 导出的只读投影，不请求远程接口。 */
import type { Category, EnterpriseGraph } from './model.ts'
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'

function isCategory(value: string): value is Category {
  return value === 'process' || value === 'object' || value === 'state'
}

/**
 * 加载随航宇面板分发的已索引图谱。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @param translate - 图谱显示文本翻译函数；省略时保持中文原文。
 * @returns 企业本体图谱投影。
 */
export async function loadEnterpriseGraph(
  t: SessionPanelText = defaultSessionPanelText,
  translate: (value: string) => string = value => value,
): Promise<EnterpriseGraph> {
  const { default: { title, nodes, edges } } = await import('./ontology-data.ts')
  return {
    title: translate(title),
    edges: edges.map(edge => ({ ...edge, label: translate(edge.label) })),
    nodes: nodes.map((node) => {
      if (!isCategory(node.category)) throw new Error(t('ontology.invalidNodeCategory'))
      return { ...node, label: translate(node.label), category: node.category }
    }),
  }
}
