// @vitest-environment jsdom
/** 两厂图谱验收；校验资源口径与关联，不请求后台。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import { parseChartSpec } from '../../yuanshu-workbench/src/client/charts/model.ts'

it('两厂图谱完整覆盖输入判断输出，保留原台账且不虚构人员', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  try {
    for (const file of ['brain-operating-data.js', 'brain-manufacturing-data.js', 'brain-equipment-data.js', 'brain-agents-data.js',
      'brain-schedule-content.js', 'brain-neural-catalog.js', 'brain-neural-activity.js', 'brain-neural-factory.js', 'brain-neural-model.js']) {
      window.eval(await readFile(resolve('packages/experimental/yuanshu-hangyu/demo/brain', file), 'utf8'))
    }
    const result: unknown = window.eval(`(() => {
      const data = HangyuNeuralFactory.scope(HangyuOperating);
      const model = HangyuNeuralModel.build(HangyuNeuralActivity.scheduleOf(HANGYU_SCHEDULE, data), data);
      return { graph: HangyuNeuralModel.graph(model, 'brain', null), factories: data.factories.map(item => item.id),
        original: HangyuOperating.factories.length, people: data.people.length, machines: data.equipmentDesk.machines.length,
        posts: model.nodes.filter(item => item.key.includes('-post-')).map(item => item.detail),
        facts: HangyuNeuralModel.facts(data, model, 'eq-flow-EQ-LA-01-2') };
    })()`)
    if (!result || typeof result !== 'object' || !('graph' in result)) throw new Error('缺少工厂投影')
    const graph = parseChartSpec(result.graph)
    if (graph.kind !== 'agent-network') throw new Error('缺少图谱')
    expect(result).toMatchObject({ factories: ['hefei', 'luan'], original: 4, people: 4, machines: 12 })
    expect(graph.nodes.length).toBeGreaterThanOrEqual(180)
    expect(graph.nodes.length).toBeLessThanOrEqual(300)
    expect(new Set(graph.nodes.map(node => node.key)).size).toBe(graph.nodes.length)
    const keys = new Set(graph.nodes.map(node => node.key))
    expect(graph.edges.every(edge => keys.has(edge.source) && keys.has(edge.target))).toBe(true)
    for (const role of ['input', 'decision', 'output']) expect(graph.nodes.filter(node => node.role === role).length).toBeGreaterThan(20)
    expect(graph.nodes.some(node => node.label.includes('跨厂窗口判断'))).toBe(true)
    expect('posts' in result && JSON.stringify(result.posts)).toContain('姓名、在岗情况与当前任务待人员台账接入')
    expect('facts' in result && JSON.stringify(result.facts)).toContain('可用性校验')
  } finally { vi.unstubAllGlobals() }
})
