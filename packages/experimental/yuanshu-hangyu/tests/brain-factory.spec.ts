// @vitest-environment jsdom
/** 厂长场景验证排程、订单去重、协同交接与资源统计；不依赖生产接口或执行写入。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { z } from 'zod'
import { parseChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'

it('四厂各自的排程、产出、资源与跨厂方向一致', async () => {
  const root=resolve('packages/experimental/yuanshu-hangyu/demo/brain')
  for (const file of ['brain-operating-data.js','brain-executive-data.js','brain-executive-model.js',
    'brain-manufacturing-data.js','brain-manufacturing-model.js']) window.eval(await readFile(resolve(root,file),'utf8'))
  for (const id of ['hefei','tianjin','nanchang','luan']) {
    const vm=z.object({ actual:z.number(), profile:z.object({ shiftPlan:z.number() }),
      orders:z.array(z.object({ id:z.string(),factories:z.array(z.string()) })),
      machines:z.array(z.object({ output:z.number() })), resources:z.array(z.unknown()),
      transfers:z.array(z.object({ from:z.string(),to:z.string(),direction:z.string() })),
      gantt:z.unknown(),revenue:z.unknown() }).parse(JSON.parse(String(window.eval(
      `JSON.stringify(window.HangyuOperating.manufacturing.select('${id}'))`))))
    expect(vm.actual).toBe(vm.machines.reduce((sum,item)=>sum+item.output,0))
    expect(vm.actual).toBeLessThanOrEqual(vm.profile.shiftPlan)
    expect(vm.resources).toHaveLength(4)
    expect(new Set(vm.orders.map(item=>item.id)).size).toBe(vm.orders.length)
    expect(vm.orders.every(item=>item.factories.includes(id))).toBe(true)
    expect(vm.transfers.every(item=>item.from===id||item.to===id)).toBe(true)
    for (const item of vm.transfers) expect(item.direction).toBe(item.from===id?'发往':'来自')
    const gantt=parseChartSpec(vm.gantt)
    if (gantt.kind!=='gantt') throw new Error('排程必须为甘特图')
    expect(gantt.tasks.every(task=>task.start>='2026-12-07'&&task.end<='2026-12-13')).toBe(true)
    if (id==='luan') expect(gantt.tasks.every(task=>task.tone==='warning')).toBe(true)
    expect(()=>parseChartSpec(vm.revenue)).not.toThrow()
  }
  expect(window.eval('window.HangyuOperating.manufacturing.select("unknown")')).toBeNull()
})

it('前端仿真只推进订单与工单进度，并发出统一时钟事件', async () => {
  const root=resolve('packages/experimental/yuanshu-hangyu/demo/brain')
  for (const file of ['brain-operating-data.js','brain-manufacturing-data.js','brain-live.js']) window.eval(await readFile(resolve(root,file),'utf8'))
  const progress=(): { order: number; work: number } => JSON.parse(String(window.eval('JSON.stringify({order:window.HangyuOperating.orders[0].progress,work:window.HangyuOperating.workOrders[0].progress})'))) as { order: number; work: number }
  const before=progress()
  let tick=0
  window.addEventListener('hangyu-live-tick',(event)=>{tick=(event as CustomEvent<{ tick: number }>).detail.tick})
  window.eval('window.HangyuLive.step()')
  const after=progress()
  expect(tick).toBe(1)
  expect(after.order).toBeGreaterThan(before.order)
  expect(after.work).toBeGreaterThan(before.work)
  expect(window.eval('window.HangyuLive.paused')).toBe(false)
  window.eval('window.HangyuLive.toggle()')
  expect(window.eval('window.HangyuLive.paused')).toBe(true)
})
