// @vitest-environment node
/** 验证会话轨迹投影：同一分析步骤下的并行调用共享父节点，结论再汇聚到这些调用。 */
import { describe, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => ({
  ...(await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')),
}))
import { argumentSummary, blocksText, clip, projectTrajectory } from '../src/client/trajectory-bridge.tsx'

const now = 1_766_000_000_000

const nodes = [
  { kind: 'user', seq: 1, time: now, content: [{ type: 'text', text: '看一下这两个文件' }] },
  {
    kind: 'assistant', seq: 2, time: now + 10, turn: 1, step: 1,
    blocks: [{ kind: 'tool-call', callId: 'c1', name: 'read', argsRaw: '{}' }, { kind: 'tool-call', callId: 'c2', name: 'read', argsRaw: '{}' }],
  },
  { kind: 'tool-result', seq: 3, time: now + 20, callId: 'c1', name: 'read', call: { name: 'read', argsRaw: '{"path":"/tmp/a.md"}' }, content: [{ type: 'text', text: '文件 A' }], isError: false, subCalls: [] },
  { kind: 'tool-result', seq: 4, time: now + 30, callId: 'c2', name: 'read', call: { name: 'read', argsRaw: '{"path":"/tmp/b.md"}' }, content: [{ type: 'text', text: '文件 B' }], isError: false, subCalls: [] },
  { kind: 'assistant', seq: 5, time: now + 40, turn: 1, step: 2, blocks: [{ kind: 'text', text: '两份文件都读完了' }] },
]

const running = [{ phase: 'start', callId: 'c9', name: 'grep', argsRaw: '{"pattern":"MAT"}' }]

describe('会话轨迹投影', () => {
  it('同一分析步骤下的两个读取共享步骤节点，而不是串成链', () => {
    const { items } = projectTrajectory(nodes, running)
    const kinds = items.map(item => item.kind)
    expect(kinds).toEqual(['input', 'step', 'tool', 'tool', 'conclusion', 'tool'])
    const step = items[1]
    const firstRead = items[2]
    const secondRead = items[3]
    if (!step || !firstRead || !secondRead || !items[0]) throw new Error('缺少步骤或调用节点')
    expect(step).toMatchObject({ kind: 'step', title: '工具编排', subtitle: 'read · read' })
    expect(step.parentId).toBe(items[0].id)
    expect(firstRead.parentId).toBe(step.id)
    expect(secondRead.parentId).toBe(step.id)
    expect(secondRead.parentId).not.toBe(firstRead.id)
  })

  it('结论汇聚到本步骤的多个调用，运行中的调用挂在当前步骤之后', () => {
    const { items, runningCount } = projectTrajectory(nodes, running)
    const conclusion = items[4]
    const firstRead = items[2]
    const secondRead = items[3]
    if (!conclusion || !firstRead || !secondRead) throw new Error('缺少结论或调用节点')
    expect(conclusion).toMatchObject({ kind: 'conclusion', title: '助手结论' })
    expect(conclusion.parentIds).toEqual([firstRead.id, secondRead.id])
    const pending = items[5]
    expect(pending).toMatchObject({ title: 'grep', status: 'calling', parentId: conclusion.id })
    expect(runningCount).toBe(1)
  })

  it('子智能体调用自身是分叉节点，子调用再挂到它下面', () => {
    const delegate = [{
      kind: 'tool-result', seq: 9, time: now, callId: 's1', name: 'subagent', call: { name: 'subagent', argsRaw: '{"description":"核对库存"}' },
      content: [], isError: false,
      subCalls: [{ phase: 'start', callId: 's2', name: 'bash', argsRaw: '{"command":"ls"}', subCalls: [] }],
    }]
    const { items } = projectTrajectory(delegate, [])
    expect(items.map(item => item.kind)).toEqual(['subagent', 'tool'])
    expect(items[1]?.parentId).toBe(items[0]?.id)
  })

  it('失败调用标记 error，参数里取有辨识度的字段做摘要', () => {
    const failed = [{ kind: 'tool-result', seq: 9, time: now, callId: 'bad', name: 'bash', call: { name: 'bash', argsRaw: '{"command":"rm -rf /tmp/x"}' }, content: [], isError: true, subCalls: [] }]
    const { items } = projectTrajectory(failed, [])
    expect(items[0]).toMatchObject({ status: 'error', meta: '失败', subtitle: 'rm -rf /tmp/x' })
  })
})

describe('轨迹投影辅助函数', () => {
  it('文本块拼接、摘要取值与截断稳定', () => {
    expect(blocksText([{ type: 'text', text: '甲' }, { type: 'reasoning', text: '乙' }, { kind: 'text', text: '丙' }])).toBe('甲 丙')
    expect(blocksText('bad')).toBe('')
    expect(argumentSummary('{"query":"库存"}')).toBe('库存')
    expect(argumentSummary('{"unknown":"x"}')).toBe('')
    expect(argumentSummary('not-json')).toBe('')
    expect(argumentSummary('{"path":"' + 'a'.repeat(120) + '"}')).toHaveLength(90)
    expect(clip('abcdef', 4)).toBe('abc…')
    expect(clip('abc', 4)).toBe('abc')
  })
})
