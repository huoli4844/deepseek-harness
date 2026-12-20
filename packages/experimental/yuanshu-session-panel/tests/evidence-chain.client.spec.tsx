// @vitest-environment jsdom
/** 业务证据链验证：按本体、SOP 流程、数据集归纳检索数量与实际采用项，不展示技术调用流水。 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => ({
  ...(await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')),
}))
import type { OntologyFlow } from '../src/client/ontology-flow/model.ts'
import type { TrajectorySelector, TrajectorySnapshotLike } from '../src/client/evidence-chain/model.ts'
import { EvidenceChainDialog } from '../src/client/evidence-chain/EvidenceChainDialog.tsx'
import { commandBusinessFiles } from '../src/client/evidence-chain/command-source.ts'
import { buildEvidenceChain } from '../src/client/evidence-chain/viewmodel.ts'
import { createTestLocale, PanelLocale } from './locale.client.tsx'

afterEach(cleanup)

const FLOWS: readonly OntologyFlow[] = [{
  title: '采购业务链路 - 主流程', focusKey: '0',
  nodes: [
    { id: '0', name: '请购管理', tables: [], x: 0, y: 0 },
    { id: '1', name: '采购订单', tables: [], x: 200, y: 0 },
  ],
  edges: [{ source: '0', target: '1', label: '下达订单' }],
}]

const ROUTE_TEXT = '1: | 订单 | data/orders.json | data/workOrders.json、data/cases.json |\n2: | 设备 | data/equipment-machines.json | data/equipment-maintenance.json |'

function readResult(seq: number, callId: string, path: string, content: string) {
  return {
    kind: 'tool-result', seq, callId, name: 'read', callTime: 100, time: 160,
    call: { name: 'read', argsRaw: JSON.stringify({ file_path: path }) }, args: {},
    content: [{ type: 'text', text: `<path>${path}</path><type>file</type><content>${content}</content>` }],
    isError: false, subCalls: [],
  }
}

const ORDERS_CONTENT = `1: ${JSON.stringify({
  metadata: { recordCount: 2 }, records: [
    { id: 'HY-025', name: '新能源壳体协同订单', status: '交付风险' },
    { id: 'HY-018', name: '精密支承组件', status: '正常' },
  ],
})}`

function hookOf(snapshot: TrajectorySnapshotLike): TrajectorySelector {
  return <Selected,>(selector: (value: TrajectorySnapshotLike) => Selected): Selected => selector(snapshot)
}

it('按本体、SOP 流程、数据集统计候选数量与实际采用项，并隐藏技术调用细节', () => {
  const snapshot: TrajectorySnapshotLike = {
    eventNodes: [
      { kind: 'user', seq: 1, content: [{ type: 'text', text: '请购管理怎么处理' }], time: 10 },
      readResult(2, 'r0', '/Users/jason/Desktop/航宇智造运营/检索入口.md', ROUTE_TEXT),
      readResult(3, 'r1', '/Users/jason/Desktop/航宇智造运营/data/orders.json', ORDERS_CONTENT),
      readResult(4, 'r2', '/Users/jason/Desktop/航宇智造运营/data/workOrders.json', '{"records":[{"id":"WO-025-A"}]}'),
      readResult(5, 'r3', '/Users/jason/Desktop/航宇智造运营/成本归集与核算口径.md', '1: # 成本归集与核算口径'),
      { kind: 'assistant', seq: 6, time: 300, turn: 1, step: 1, blocks: [{ kind: 'text', text: '请购管理之后进入采购订单，HY-025 存在交付风险。' }] },
    ],
    runningCalls: [
      { callId: 'r4', name: 'read', phase: 'start', argsRaw: JSON.stringify({ file_path: '/Users/jason/Desktop/航宇智造运营/data/equipment-machines.json' }), time: 310 },
    ],
  }
  const model = buildEvidenceChain(snapshot, FLOWS)
  expect(model.isEmpty).toBe(false)
  expect(model.categories.map(item => item.label)).toEqual(['本体数据', 'SOP 流程', '业务数据集'])
  const ontology = model.categories[0]!
  expect(ontology.adopted.map(item => item.title)).toEqual(['成本归集与核算口径', '请购管理', '采购订单'])
  expect(ontology.candidateCount).toBe(3)
  expect(ontology.adoptedCount).toBe(3)
  const sop = model.categories[1]!
  expect(sop.candidateCount).toBe(1)
  expect(sop.adopted.map(item => item.title)).toEqual(['采购业务链路 - 主流程'])
  const dataset = model.categories[2]!
  expect(dataset.status).toBe('running')
  expect(dataset.adopted.map(item => item.title)).toEqual(['订单数据集', '工单数据集'])
  expect(dataset.adopted[0]?.subtitle).toBe('data/orders.json')
  expect(dataset.adopted[0]?.summary).toBe('2 条记录 · 字段 id、name、status')
  expect(dataset.adoptedCount).toBe(2)
  expect(dataset.candidateCount).toBeGreaterThanOrEqual(5)
  expect(dataset.adopted.some(item => item.title.includes('检索入口'))).toBe(false)
  expect(model.analysis?.summary).toContain('综合采用 3 个本体节点、1 条 SOP 流程、2 个业务数据集')
  expect(model.analysis?.status).toBe('running')
  expect(model.output?.body).toContain('HY-025 存在交付风险')
  expect(model.summary).toContain('本体 3')
  expect(model.summary).toContain('SOP 流程 1')
  expect(model.summary).toContain('业务数据集 2')
})

it('业务口径文档归入本体数据，仅读取检索路由时返回空态', () => {
  const ruleModel = buildEvidenceChain({
    eventNodes: [
      { kind: 'user', seq: 1, content: [] },
      readResult(2, 'r1', '/x/成本归集与核算口径.md', '1: # 成本归集与核算口径'),
    ],
  }, [])
  expect(ruleModel.categories[0]?.adopted[0]).toMatchObject({
    title: '成本归集与核算口径', subtitle: '业务口径文档', summary: '已读取业务口径文档',
  })
  const routingOnly = buildEvidenceChain({
    eventNodes: [{ kind: 'user', seq: 1, content: [] }, readResult(2, 'r1', '/x/检索入口.md', ROUTE_TEXT)],
  }, FLOWS)
  expect(routingOnly.isEmpty).toBe(true)
  expect(routingOnly.summary).toContain('暂无可追溯的业务证据')
  expect(buildEvidenceChain({ eventNodes: [{ kind: 'user', seq: 1, content: [] }] }, FLOWS).isEmpty).toBe(true)
})

it('弹窗展示业务证据、采用项、分析与输出，并随真实轨迹动态更新', () => {
  const onClose = vi.fn()
  const initial: TrajectorySnapshotLike = {
    eventNodes: [
      { kind: 'user', seq: 1, content: [] },
      readResult(2, 'r1', '/Users/jason/Desktop/航宇智造运营/data/orders.json', ORDERS_CONTENT),
    ],
  }
  const view = render(<PanelLocale><EvidenceChainDialog flows={FLOWS} useTrajectory={hookOf(initial)} onClose={onClose} /></PanelLocale>)
  expect(screen.getByRole('dialog', { name: '证据链' })).toBeTruthy()
  const datasetCard = screen.getByRole('article', { name: '业务数据集检索结果' })
  expect(datasetCard.textContent).toContain('订单数据集')
  expect(datasetCard.textContent).toContain('采用 1 个文件')
  expect(screen.getByRole('article', { name: 'SOP 流程检索结果' }).textContent).toContain('本轮未采用 SOP 流程')
  expect(screen.queryByRole('article', { name: '助手回复' })).toBeNull()

  const next: TrajectorySnapshotLike = {
    eventNodes: [
      ...(initial.eventNodes ?? []),
      readResult(3, 'r2', '/Users/jason/Desktop/航宇智造运营/data/workOrders.json', '{"records":[{"id":"WO-025-A"}]}'),
      { kind: 'assistant', seq: 4, time: 300, turn: 1, step: 1, blocks: [{ kind: 'text', text: '最终回答内容' }] },
    ],
  }
  view.rerender(<PanelLocale><EvidenceChainDialog flows={FLOWS} useTrajectory={hookOf(next)} onClose={onClose} /></PanelLocale>)
  const updatedDataset = screen.getByRole('article', { name: '业务数据集检索结果' })
  expect(updatedDataset.textContent).toContain('工单数据集')
  expect(updatedDataset.textContent).toContain('采用 2 个文件')
  expect(screen.getByRole('article', { name: '业务证据综合分析' }).textContent)
    .toContain('综合采用 0 个本体节点、0 条 SOP 流程、2 个业务数据集')
  expect(screen.getByRole('article', { name: '助手回复' }).textContent).toContain('最终回答内容')
  expect(document.body.textContent).not.toContain('yuanshu_flow_guide')
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(onClose).toHaveBeenCalledOnce()
})

it('实时流式更新：运行中工具与 partial 文本推送阶段状态和采用项', () => {
  const snapshot: TrajectorySnapshotLike = {
    eventNodes: [
      { kind: 'user', seq: 1, content: [{ type: 'text', text: '请购管理怎么处理' }] },
      readResult(2, 'r1', '/Users/jason/Desktop/航宇智造运营/data/orders.json', ORDERS_CONTENT),
    ],
    runningCalls: [
      { callId: 'f1', name: 'yuanshu_flow_guide', phase: 'start', argsRaw: JSON.stringify({ mode: 'flow', flow_key: '0' }), time: 1 },
    ],
    partial: { blocks: [{ kind: 'text', text: '请购管理' }] },
  }
  const model = buildEvidenceChain(snapshot, FLOWS)
  expect(model.categories[0]?.status).toBe('running')
  expect(model.categories[1]?.status).toBe('running')
  expect(model.categories[0]?.adopted.map(item => item.title)).toContain('请购管理')
  expect(model.categories[1]?.adopted.map(item => item.title)).toContain('采购业务链路 - 主流程')
  expect(model.output?.status).toBe('running')
  expect(model.output?.body).toContain('请购管理')
  expect(model.hasRunning).toBe(true)

  const next = buildEvidenceChain({
    ...snapshot,
    partial: { blocks: [{ kind: 'text', text: '请购管理之后进入采购订单' }] },
  }, FLOWS)
  expect(next.categories[0]?.adopted.map(item => item.title)).toEqual(
    expect.arrayContaining(['请购管理', '采购订单']),
  )
  expect(next.output?.body).toContain('采购订单')
})

it('通过命令读取业务数据集时计入业务数据集采用项', () => {
  const loopCommand = 'for f in energy-targets energy-baseline; do echo "===== $f ====="; cat data/$f.json; echo; done'
  const scriptCommand = 'cd "/Users/jason/Desktop/航宇智造运营" && python3 - <<\'EOF\'\n'
    + 'import json\nL=lambda f: json.load(open(f\'data/{f}.json\'))[\'records\']\n'
    + 't=L(\'energy-targets\'); b=L(\'energy-baseline\')\nEOF'
  expect(commandBusinessFiles(loopCommand)).toEqual(['data/energy-targets.json', 'data/energy-baseline.json'])
  expect(commandBusinessFiles(scriptCommand)).toEqual(['data/energy-targets.json', 'data/energy-baseline.json'])
  expect(commandBusinessFiles('wc -c data/energy-*.json data/factory-profiles.json; grep -n energy 文件目录.md | head')).toEqual([])
  expect(commandBusinessFiles('cat data/energy-*.json')).toHaveLength(8)
  const snapshot: TrajectorySnapshotLike = {
    eventNodes: [
      { kind: 'user', seq: 1, content: [{ type: 'text', text: '如何将工厂能耗降低 5%？' }] },
      {
        kind: 'tool-result', seq: 2, callId: 'b1', name: 'bash', callTime: 100, time: 160,
        call: { name: 'bash', argsRaw: JSON.stringify({ command: loopCommand }) }, args: {},
        content: [{ type: 'text', text: '===== energy-targets =====\n{}' }], isError: false, subCalls: [],
      },
      {
        kind: 'tool-result', seq: 3, callId: 'b2', name: 'bash', callTime: 170, time: 200,
        call: { name: 'bash', argsRaw: JSON.stringify({ command: 'wc -c data/energy-*.json data/factory-profiles.json' }) },
        args: {}, content: [{ type: 'text', text: 'ok' }], isError: false, subCalls: [],
      },
      { kind: 'assistant', seq: 4, time: 300, turn: 1, step: 2, blocks: [{ kind: 'text', text: '能耗目标与基线已核对。' }] },
    ],
  }
  const model = buildEvidenceChain(snapshot, FLOWS)
  const dataset = model.categories[2]!
  expect(dataset.adopted.map(item => item.title)).toEqual(['能耗目标数据集', '能耗基线数据集'])
  expect(dataset.adopted[0]).toMatchObject({ subtitle: 'data/energy-targets.json', summary: '已通过命令读取数据集' })
  expect(dataset.adopted.some(item => item.title.includes('工厂数据集'))).toBe(false)
  expect(model.analysis?.summary).toContain('2 个业务数据集')
})

it('语言切换后证据链弹窗与归纳模型立即切换为英文', () => {
  const locale = createTestLocale('zh')
  const snapshot: TrajectorySnapshotLike = {
    eventNodes: [
      { kind: 'user', seq: 1, content: [] },
      readResult(2, 'r1', '/Users/jason/Desktop/航宇智造运营/data/orders.json', ORDERS_CONTENT),
    ],
  }
  render(<PanelLocale locale={locale}>
    <EvidenceChainDialog flows={FLOWS} useTrajectory={hookOf(snapshot)} onClose={() => {}} />
  </PanelLocale>)
  expect(screen.getByRole('dialog', { name: '证据链' })).toBeTruthy()
  act(() => { locale.setActive('en') })
  expect(screen.getByRole('dialog', { name: 'Evidence chain' })).toBeTruthy()
  const datasetCard = screen.getByRole('article', { name: 'Business datasets retrieval results' })
  expect(datasetCard.textContent).toContain('Orders dataset')
  expect(datasetCard.textContent).toContain('Adopted 1 files')
  expect(screen.getByText('Business evidence chain · Current turn')).toBeTruthy()
})

it('没有业务证据时弹窗显示真实空态并支持关闭', () => {
  const onClose = vi.fn()
  render(<PanelLocale><EvidenceChainDialog flows={FLOWS} useTrajectory={hookOf({ eventNodes: [{ kind: 'user', seq: 1, content: [] }] })} onClose={onClose} /></PanelLocale>)
  expect(screen.getByText('暂无可追溯的业务证据')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '关闭证据链' }))
  expect(onClose).toHaveBeenCalledOnce()
})
