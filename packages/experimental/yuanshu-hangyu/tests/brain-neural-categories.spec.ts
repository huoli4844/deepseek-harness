// @vitest-environment jsdom
/** 星云业务分类与显隐投影验收；只加载既有场景快照，不接入后台。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import { parseChartSpec } from '../../yuanshu-workbench/src/client/charts/model.ts'

it('五类业务节点均存在，分类隐藏保留稳定节点索引与关联关系', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  try {
    for (const file of ['brain-operating-data.js', 'brain-manufacturing-data.js', 'brain-equipment-data.js',
      'brain-agents-data.js', 'brain-schedule-content.js', 'brain-neural-catalog.js', 'brain-neural-activity.js', 'brain-neural-model.js']) {
      window.eval(await readFile(resolve('packages/experimental/yuanshu-hangyu/demo/brain', file), 'utf8'))
    }
    const result: unknown = window.eval(`(() => {
      const schedule = HangyuNeuralActivity.scheduleOf(HANGYU_SCHEDULE, HangyuOperating);
      const model = HangyuNeuralModel.build(schedule, HangyuOperating);
      return { deviceFacts: HangyuNeuralModel.facts(HangyuOperating, model, 'machine-0'),
        child: HangyuNeuralActivity.profileOf(HangyuNeuralActivity.create(HangyuOperating, schedule.units), 'dispatch-plan-agent'),
        visible: HangyuNeuralModel.graph(model, 'brain', null),
        hidden: HangyuNeuralModel.graph(model, 'brain', null, new Set(['equipment', 'personnel', 'department', 'task', 'workorder'])) };
    })()`)
    if (!result || typeof result !== 'object' || !('visible' in result) || !('hidden' in result)) throw new Error('缺少投影')
    expect('deviceFacts' in result && JSON.stringify(result.deviceFacts)).toContain('实时采集')
    expect('child' in result && JSON.stringify(result.child)).toContain('任务拆解与排程子智能体')
    const visible = parseChartSpec(result.visible), hidden = parseChartSpec(result.hidden)
    if (visible.kind !== 'agent-network' || hidden.kind !== 'agent-network') throw new Error('缺少图谱')
    for (const category of ['equipment', 'personnel', 'department', 'task', 'workorder']) {
      expect(visible.nodes.some(node => node.category === category)).toBe(true)
      expect(hidden.nodes.filter(node => node.category === category).every(node => node.hidden)).toBe(true)
    }
    expect(hidden.nodes.map(node => node.key)).toEqual(visible.nodes.map(node => node.key))
    expect(hidden.nodes.find(node => node.key === 'brain')?.hidden).toBe(false)
    expect(visible.nodes.find(node => node.key === 'dispatch')?.severity).toBe('normal')
    expect(visible.nodes.find(node => node.key === 'dispatch-adapt-agent')?.severity).toBe('normal')
    expect(visible.nodes.some(node => node.category === 'equipment' && node.severity === 'critical')).toBe(true)
    const keys = new Set(hidden.nodes.map(node => node.key))
    expect(hidden.edges.every(edge => keys.has(edge.source) && keys.has(edge.target))).toBe(true)
  } finally { vi.unstubAllGlobals() }
})
