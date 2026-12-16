/** 对话节点提及检测验证：截取当前对话、匹配节点并按需回退定位流程。 */
import { expect, it } from 'vitest'
import type { OntologyFlow } from '../src/client/ontology-flow/model.ts'
import {
  findOntologyMention, latestExchange, resolveOntologyFocus, type MentionMessage,
} from '../src/client/ontology-flow/mentions.ts'

const flows: readonly OntologyFlow[] = [
  {
    title: '采购业务链路 - 主流程',
    nodes: [
      { id: '0', name: '请购管理', x: 0, y: 0, tables: [] },
      { id: '1', name: '采购订单', x: 0, y: 0, tables: [] },
    ],
    edges: [],
  },
  {
    title: '生产制造业务链路 - 主流程',
    nodes: [{ id: '0', name: '生产工单', x: 0, y: 0, tables: [] }],
    edges: [],
  },
]

function message(seq: number, role: MentionMessage['role'], text: string, key = `m${seq}`): MentionMessage {
  return { key, seq, role, text }
}

it('只截取基线之后的对话，并从最近一条用户消息开始', () => {
  const messages = [
    message(1, 'user', '历史问题请购管理'),
    message(2, 'assistant', '历史回答'),
    message(3, 'user', '采购订单怎么处理'),
    message(4, 'assistant', '采购订单需要审核'),
  ]
  expect(latestExchange(messages, 2).map(item => item.seq)).toEqual([3, 4])
  expect(latestExchange(messages, 4)).toEqual([])
})

it('匹配最后提到的节点并带上所在流程与节点编号', () => {
  const mention = findOntologyMention(flows, [
    message(3, 'user', '请购管理怎么生成采购订单'),
    message(4, 'assistant', '采购订单审核后形成请购管理记录'),
  ])
  expect(mention?.focus).toEqual({
    kind: 'ontology-flow-node',
    flowTitle: '采购业务链路 - 主流程',
    nodeId: '0',
    nodeName: '请购管理',
  })
  expect(mention?.signature).toBe('m4:采购业务链路 - 主流程:0')
  expect(findOntologyMention(flows, [message(5, 'assistant', '今天天气不错')])).toBeNull()
})

it('同名节点按消息内提及所属流程的命中数优先，并支持按流程标题或名称回退定位', () => {
  const duplicated: readonly OntologyFlow[] = [
    { title: '其他流程', nodes: [{ id: 'x', name: '采购订单', x: 0, y: 0, tables: [] }], edges: [] },
    {
      title: '采购业务链路 - 主流程',
      nodes: [{ id: '1', name: '采购订单', x: 0, y: 0, tables: [] }, { id: '2', name: '付款申请', x: 0, y: 0, tables: [] }],
      edges: [],
    },
  ]
  const mention = findOntologyMention(duplicated, [message(1, 'user', '采购订单审批完成后发起付款申请')])
  expect(mention?.focus.flowTitle).toBe('采购业务链路 - 主流程')
  expect(resolveOntologyFocus(flows, {
    kind: 'ontology-flow-node', flowTitle: '采购业务链路 - 主流程', nodeId: '1', nodeName: '采购订单',
  })?.node.id).toBe('1')
  expect(resolveOntologyFocus(flows, {
    kind: 'ontology-flow-node', flowTitle: '已删除流程', nodeId: 'missing', nodeName: '生产工单',
  })?.flow.title).toBe('生产制造业务链路 - 主流程')
  expect(resolveOntologyFocus(flows, {
    kind: 'ontology-flow-node', flowTitle: '不存在', nodeId: 'missing', nodeName: '未知节点',
  })).toBeNull()
})
