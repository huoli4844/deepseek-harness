// @vitest-environment jsdom
/** 安全与环保模拟实时数据：步进更新环境点位、趋势曲线与安全指数，不依赖网络。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { beforeAll, expect, it } from 'vitest'

interface SafetyEnvironmentPoint {
  value: number
  state: string
  trend: number[]
  time: string
  thresholdProgress: number | null
}

interface SafetyViewModel {
  environment: SafetyEnvironmentPoint[]
  environmentMetrics: { key: string; value: string }[]
  liveSafety: { value: number; state: string; trend: number[] }
}

let createViewModel: () => SafetyViewModel

beforeAll(async () => {
  const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
  for (const file of ['brain-safety-data.js', 'brain-safety-model.js', 'brain-safety-view.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
  createViewModel = () => window.eval('window.HangyuSafetyModel.createViewModel(window.HangyuSafetyData)') as SafetyViewModel
})

it('模拟采样推进时更新点位读数、状态、趋势和安全指数', () => {
  const viewModel = createViewModel()
  const point = viewModel.environment[0]!
  const previousValue = point.value
  const previousTrend = [...point.trend]
  const previousLiveTrend = [...viewModel.liveSafety.trend]
  const previousLiveValue = viewModel.liveSafety.value
  Object.assign(window, { safetyViewModel: viewModel, safetyRandom: () => 0.75 })
  window.eval('window.HangyuSafetyModel.step(window.safetyViewModel, window.safetyRandom)')
  expect(point.value).not.toBe(previousValue)
  expect(point.trend).toEqual([...previousTrend.slice(1), point.value])
  expect(point.time).toMatch(/^\d{2}:\d{2}:\d{2}$/)
  expect(['正常', '关注', '异常']).toContain(point.state)
  expect(viewModel.liveSafety.trend).toEqual([...previousLiveTrend.slice(1), viewModel.liveSafety.value])
  expect(viewModel.liveSafety.value).not.toBe(previousLiveValue)
  expect(['良好', '平稳', '关注']).toContain(viewModel.liveSafety.state)
  const alerts = viewModel.environment.filter(item => item.state !== '正常').length
  expect(viewModel.environmentMetrics.find(item => item.key === 'alerts')?.value).toBe(String(alerts))
})

it('视频通道甘特图按告警等级展示绿色、黄色和红色时段', () => {
  Object.assign(window, { safetyViewModel: createViewModel() })
  const cam01 = String(window.eval('window.HangyuSafetyView.cameraTimeline(window.safetyViewModel, "CAM-01")'))
  expect(cam01).toContain('safety-timeline-segment is-normal')
  expect(cam01).toContain('safety-timeline-segment is-warn')
  expect(cam01).not.toContain('safety-timeline-segment is-alarm')
  expect(cam01).toContain('未佩戴护目镜')
  const cam04 = String(window.eval('window.HangyuSafetyView.cameraTimeline(window.safetyViewModel, "CAM-04")'))
  expect(cam04).toContain('safety-timeline-segment is-alarm')
  expect(cam04).toContain('通道占用 · 较大')
})
