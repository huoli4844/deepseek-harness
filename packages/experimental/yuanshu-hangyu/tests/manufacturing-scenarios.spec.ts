/** 核对落库场景进入原制造页面后，展示值和不可执行动作保持一致。 */
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { expect, it } from 'vitest'

const root = new URL('../demo/manufacturing/', import.meta.url)

function page() {
  const html = readFileSync(new URL('index.html', root), 'utf8')
  const dom = new JSDOM(html, { runScripts: 'outside-only',
    url: 'http://localhost/yuanshu-hangyu/manufacturing/index.html',
    referrer: 'http://localhost/workspace' })
  for (const name of ['scenario-data.js', 'scenario-early.js', 'scenario-late.js']) {
    dom.window.eval(readFileSync(new URL(name, root), 'utf8'))
  }
  return dom
}

function send(dom: JSDOM, scenes: readonly { readonly domain: string; readonly payload: object }[]) {
  dom.window.dispatchEvent(new dom.window.MessageEvent('message', {
    source: dom.window.parent, origin: 'http://localhost',
    data: { type: 'hangyu-manufacturing-snapshot',
      scenarios: scenes.map(scene => ({ ...scene, dataset_version: 1, data_kind: 'simulation' })) },
  }))
}

it('排程页显示物料和库位快照，并阻止没有写入接口的排程确认', () => {
  const dom = page()
  send(dom, [
    { domain: 'operations', payload: { records: [{ op_id: 'OP-001', status: 'completed', segment: '备料' }] } },
    { domain: 'schedule', payload: { records: [], lines: [], freeze_list: ['WO-001'],
      candidate_plans: [{ plan: 'A', selected: true, delivered: 1, total: 2,
        delay_min: 17, changeover: 1, frozen_wo: 1 }], metrics: { affected_orders: 1 } } },
    { domain: 'work-orders', payload: { records: [{ wo_id: 'WO-001', lane: 'LINE-A' }] } },
    { domain: 'equipment', payload: { records: [{ equipment_id: 'EQ-BODY-01', status_code: 'fault' }] } },
    { domain: 'materials', payload: { records: [{ material_id: 'MAT-KIT-06', book_qty: 10,
      variance: -2, state: '盘亏', bin_id: 'A-01' }] } },
    { domain: 'workstations', payload: { records: [{ ws_id: 'WS-01', line: 'LINE-A' }] } },
    { domain: 'bins', payload: { records: [{ bin_id: 'A-01', capacity_pallet: 10, occupied_pallet: 4 }] } },
  ])
  const document = dom.window.document
  expect(document.querySelector('#hangyu-resource-snapshot')?.textContent).toContain('已占 4/10 托位')
  expect(document.querySelector('#hangyu-operation-snapshot')?.textContent).toContain('工序段 · 1')
  expect(document.querySelector('#hangyu-resource-snapshot')?.textContent).toContain('MAT-KIT-06: -2 件')
  expect(document.querySelector('#p3 .ab-note')?.textContent).toContain('尚无排程发布与审批接口')
  expect((document.querySelector('#p3 .action-bar [data-modal-open]') as HTMLButtonElement).disabled).toBe(true)
  dom.window.close()
})

it('复盘明细和规则表读取场景记录，采纳与评审按钮保持不可执行', () => {
  const dom = page()
  send(dom, [
    { domain: 'orders', payload: { records: [{ order_id: 'ORD-001', product_id: 'PRD-1', product_name: '测试件' }] } },
    { domain: 'metrics', payload: { improvements: [{ id: 'KB-C1', title: '工艺建议', source: 'WO-001',
      basis: '实测', status: '待评审' }], order_delivery: [{ order_id: 'ORD-001', qty: 8,
      due_minute: 100, actual_finish_minute: 95, deviation_minute: -5, status: '达成' }] } },
    { domain: 'rules', payload: { records: [{ id: 'P-TEST', kind: '校核', desc: '设备合规',
      trig: 3, last: '21:05', result: '通过', expr: 'x == 1', samples: [] }] } },
  ])
  const document = dom.window.document
  expect(document.querySelector('#p7 .card-title')?.textContent).toBeTruthy()
  expect(document.querySelector('#p7 table tbody')?.textContent).toContain('ORD-001')
  expect(document.querySelector('#p9 table tbody')?.textContent).toContain('P-TEST')
  expect(document.querySelector('#p7 [data-adopt]')).toBeNull()
  expect([...document.querySelectorAll<HTMLButtonElement>('#p9 button')]
    .find(button => button.textContent?.includes('评审接口待接入'))?.disabled).toBe(true)
  dom.window.close()
})
