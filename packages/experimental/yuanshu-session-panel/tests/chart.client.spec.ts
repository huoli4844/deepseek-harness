/** 窄栏关系图回归：不带业务坐标进入环形布局，避免节点被拉伸或裁切。 */
import { expect, it } from 'vitest'
import { chartOptions } from '@deepseek-ai/dsh-yuanshu-doclib/src/client/charts/viewmodel.ts'
import { agentNetwork } from '../src/client/network.ts'
it('环形关系图保留真实节点和标签，不沿用业务球体动画', () => {
  const spec = agentNetwork([{ id: 'root', title: '当前会话', running: false },
    { id: 'child', parentId: 'root', title: '审核助手', running: true }])
  const options = chartOptions(spec, ['blue', 'green'], { ink: 'white' })
  expect(options.series).toMatchObject([{ type: 'graph', layout: 'circular', label: { show: true, color: 'white' },
    data: [{ name: '当前会话' }, { name: '审核助手' }], links: [{ source: 'agent-0', target: 'agent-1' }] }])
  expect(JSON.stringify(options)).not.toContain('"x":')
})
