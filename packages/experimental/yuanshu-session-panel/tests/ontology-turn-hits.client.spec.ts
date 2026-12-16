/** 对话当前轮次节点命中验证：累计本轮命中、新轮次清空、长节点名优先。 */
import { expect, it } from 'vitest'
import type { OntologyFlow } from '../src/client/ontology-flow/model.ts'
import { currentTurnMessages, type MentionMessage } from '../src/client/ontology-flow/mentions.ts'
import { matchEnterpriseNodeHits, matchFlowNodeHits } from '../src/client/ontology/turn-hits.ts'
import type { EnterpriseGraph } from '../src/client/ontology/model.ts'

const flows: readonly OntologyFlow[] = [{
  title: '采购业务链路 - 主流程',
  nodes: [
    { id: '0', name: '请购管理', x: 0, y: 0, tables: [] },
    { id: '1', name: '采购订单', x: 0, y: 0, tables: [] },
    { id: '2', name: '到货登记', x: 0, y: 0, tables: [] },
  ],
  edges: [],
}]

const graph: EnterpriseGraph = {
  title: '测试图谱',
  nodes: [
    { label: '过程', category: 'object', x: 0, y: 0 },
    { label: '制造过程', category: 'process', x: 1, y: 0 },
    { label: '制造过程改进', category: 'process', x: 2, y: 0 },
    { label: '顾客要求', category: 'object', x: 3, y: 0 },
  ],
  edges: [],
}

function message(seq: number, role: MentionMessage['role'], text: string, turnStart?: boolean): MentionMessage {
  return { key: `m${seq}`, seq, role, text, ...(turnStart === undefined ? {} : { turnStart }) }
}

it('累计当前轮次命中，并在新的用户提问到来时清空旧轮次', () => {
  const turn = [
    message(1, 'user', '旧问题提到制造过程改进', true),
    message(2, 'assistant', '旧回答'),
    message(3, 'user', '请购管理怎么处理', true),
    message(4, 'assistant', '请购管理生成采购订单'),
    message(5, 'user', '补充到货登记', false),
  ]
  expect(currentTurnMessages(turn).map(item => item.seq)).toEqual([3, 4, 5])
  expect(matchFlowNodeHits(flows, currentTurnMessages(turn)).map(hit => hit.nodeName))
    .toEqual(['请购管理', '采购订单', '到货登记'])
  const nextTurn = [...turn, message(6, 'user', '只讨论采购订单', true)]
  expect(matchFlowNodeHits(flows, currentTurnMessages(nextTurn)).map(hit => hit.nodeName))
    .toEqual(['采购订单'])
})

it('企业本体匹配忽略过短泛化名称并优先完整长名称', () => {
  const hits = matchEnterpriseNodeHits(graph, [message(1, 'user', '请关注制造过程改进与顾客要求', true)])
  expect(hits.map(id => graph.nodes[id]?.label)).toEqual(['制造过程改进', '顾客要求'])
  expect(matchEnterpriseNodeHits(graph, [message(2, 'assistant', '这里只提到过程')])).toEqual([])
  expect(matchEnterpriseNodeHits(graph, [])).toEqual([])
})
