/** 顺序信息包的时间契约测试；不启动图表引擎或依赖网络。 */
import { expect, it } from 'vitest'
import { agentPacketPhase } from '../../yuanshu-doclib/src/client/charts/agent-packets.ts'

it('信息先汇入，归集期间不跨球体，随后从外侧端口分发', () => {
  expect(agentPacketPhase(500, 0)).toMatchObject({ inbound: true, visible: true })
  expect(agentPacketPhase(1800, 0).visible).toBe(false)
  expect(agentPacketPhase(3200, 0)).toMatchObject({ inbound: false, visible: true })
  expect(agentPacketPhase(4500, 0).visible).toBe(false)
  expect(agentPacketPhase(500, 1)).not.toEqual(agentPacketPhase(500, 0))
})

it('信息流速度与智能调度中继段每秒完成路径的速度范围一致', () => {
  const travelled = agentPacketPhase(1000, 0).progress - agentPacketPhase(0, 0).progress
  expect(travelled).toBeGreaterThanOrEqual(0.62)
  expect(travelled).toBeLessThanOrEqual(0.87)
})
