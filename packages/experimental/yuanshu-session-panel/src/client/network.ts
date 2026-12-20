/** 智能体关系图纯投影；只使用实际会话关系，复用资料中心的受控图表格式。 */
import type { ChartSpec } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import type { AgentNode } from './model.ts'
import { defaultSessionPanelText, type SessionPanelText } from './locales.ts'

/**
 * 将可见家族映射为紧凑关系图；区分当前会话与子智能体。
 * @param agents - 当前会话及其可见子智能体。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 智能体协作关系图表规格。
 */
export function agentNetwork(agents: readonly AgentNode[], t: SessionPanelText = defaultSessionPanelText): ChartSpec {
  const visible = agents.slice(0, 80)
  const ids = new Map(visible.map((node, index) => [node.id, `agent-${index}`]))
  return {
    kind: 'agent-network', layout: 'radial', title: t('network.title'), motion: agents.some(node => node.running),
    nodes: visible.map((node, index) => {
      const angle = (index - 1) * Math.PI * 2 / Math.max(visible.length - 1, 1)
      return {
        key: `agent-${index}`,
        label: index === 0 ? t('session.current') : node.title.slice(0, 40),
        caption: node.running ? t('session.status.running') : t('session.status.idle'),
        x: index === 0 ? 0 : Math.round(Math.cos(angle) * 160), y: index === 0 ? 0 : Math.round(Math.sin(angle) * 120),
        role: index === 0 ? 'brain' : 'agent', selected: index === 0,
        active: node.running, waiting: false,
      }
    }),
    edges: visible.flatMap((node) => {
      const source = node.parentId === undefined ? undefined : ids.get(node.parentId)
      const target = ids.get(node.id)
      return source && target ? [{ source, target, label: t('network.edge.delegate'), active: node.running }] : []
    }),
  }
}
