/** 验证制造原型在接收后台快照后，原有事件、规则和知识位置展示数据库事实。 */
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { expect, it, vi } from 'vitest'

it('在原 HTML 中更新规则、知识和异常事件，保留原页面结构', () => {
  const root = new URL('../demo/manufacturing/', import.meta.url)
  const html = readFileSync(new URL('index.html', root), 'utf8')
  const script = readFileSync(new URL('live-data.js', root), 'utf8')
  const dom = new JSDOM(html, {
    runScripts: 'outside-only', url: 'http://localhost/yuanshu-hangyu/manufacturing/index.html',
    referrer: 'http://localhost/workspace',
  })
  const { window } = dom
  window.eval(script)
  const payload = {
    dataset_code: 'hangyu-manufacturing-prototype', dataset_version: 1,
    counts: { orders: 25, work_orders: 45, operations: 180, equipment: 42,
      rules: 12, knowledge: 128, events: 7 },
    work_order_status: { frozen: 2 },
    orders: [{ code: 'ORD-001', product: '测试产品', status: 'in_progress', quantity: 8 }],
    work_orders: [], equipment: [],
    rules: [{ code: 'P-EQUIPMENT', kind: '校核', description: '设备资质须有效', trigger_count: 52 }],
    knowledge: [{ code: 'KB-001', category: 'ProcessWindow', title: '压力窗口', cited_count: 4 }],
    events: [{ code: 'EV-01', title: '设备故障', description: '测试设备停机', source: '设备系统' }],
  }
  window.dispatchEvent(new window.MessageEvent('message', {
    source: window.parent, origin: 'http://localhost', data: { type: 'hangyu-manufacturing-snapshot', payload },
  }))
  expect(window.document.querySelector('#hangyu-live-cover')?.hasAttribute('hidden')).toBe(true)
  expect(window.document.querySelectorAll('.page')).toHaveLength(10)
  expect(window.document.querySelector('#p9 [data-rule="P-EQUIPMENT"] .li-meta')?.textContent).toBe('52')
  expect(window.document.querySelector('#p8 #cat-tree [data-cat="ProcessWindow"] .ti-c')?.textContent).toBe('1')
  expect(window.document.querySelector('#p3 .event-card .cc-body')?.textContent).toBe('测试设备停机')
  dom.window.close()
})

it('点击原订单表中的编号后请求后台详情，并在原样式抽屉显示工单工序', () => {
  const root = new URL('../demo/manufacturing/', import.meta.url)
  const html = readFileSync(new URL('index.html', root), 'utf8')
  const script = readFileSync(new URL('order-detail.js', root), 'utf8')
  const dom = new JSDOM(html, {
    runScripts: 'outside-only', url: 'http://localhost/yuanshu-hangyu/manufacturing/index.html',
    referrer: 'http://localhost/workspace',
  })
  const { window } = dom
  window.eval(script)
  const send = vi.spyOn(window.parent, 'postMessage')
  window.dispatchEvent(new window.MessageEvent('message', {
    source: window.parent, origin: 'http://localhost',
    data: { type: 'hangyu-manufacturing-snapshot', payload: { orders: [{ code: 'ORD-001' }] } },
  }))
  const button = window.document.querySelector('[data-hangyu-order="ORD-001"]')
  expect(button).toBeTruthy()
  if (!button) throw new Error('未显示订单按钮')
  button.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  expect(send).toHaveBeenCalledWith({ type: 'hangyu-manufacturing-order-request', code: 'ORD-001' }, 'http://localhost')
  window.dispatchEvent(new window.MessageEvent('message', {
    source: window.parent, origin: 'http://localhost',
    data: { type: 'hangyu-manufacturing-order-result', code: 'ORD-001', payload: {
      order: { code: 'ORD-001', product: '机身框缘条', quantity: 8, status: 'in_progress',
        due_date: '2026-12-03', work_order_count: 1, operation_count: 1 },
      work_orders: [{ code: 'WO-001-01', status: 'completed', quantity: 8, workshop: 'LINE-A',
        plan_start: null, plan_end: null, operations: [
          { code: 'OP-001', process: '备料', status: 'completed', equipment_code: 'EQ-PREP-01' },
        ] }],
    } },
  }))
  expect(window.document.getElementById('hangyu-order-body')?.textContent).toContain('WO-001-01')
  expect(window.document.getElementById('hangyu-order-body')?.textContent).toContain('OP-001')
  dom.window.close()
})

it('数据库订单档案在原页面按关键词查询并展示服务端分页结果', () => {
  const root = new URL('../demo/manufacturing/', import.meta.url)
  const html = readFileSync(new URL('index.html', root), 'utf8')
  const script = readFileSync(new URL('order-list.js', root), 'utf8')
  const dom = new JSDOM(html, {
    runScripts: 'outside-only', url: 'http://localhost/yuanshu-hangyu/manufacturing/index.html',
    referrer: 'http://localhost/workspace',
  })
  const { window } = dom
  window.eval(script)
  const send = vi.spyOn(window.parent, 'postMessage')
  window.dispatchEvent(new window.MessageEvent('message', {
    source: window.parent, origin: 'http://localhost',
    data: { type: 'hangyu-manufacturing-snapshot', payload: {} },
  }))
  expect(send).toHaveBeenCalledWith({ type: 'hangyu-manufacturing-list-request', page: 1,
    keyword: '', sortBy: 'code', sortDir: 'asc' }, 'http://localhost')
  window.dispatchEvent(new window.MessageEvent('message', {
    source: window.parent, origin: 'http://localhost',
    data: { type: 'hangyu-manufacturing-list-result', page: 1, keyword: '', sortBy: 'code', sortDir: 'asc', payload: {
      total: 25, items: [{ code: 'ORD-001', product: '机身框缘条', quantity: 8,
        due_date: '2026-12-03', work_order_count: 2, operation_count: 8, status: 'in_progress' }],
    } },
  }))
  expect(window.document.querySelector('#hangyu-order-list tbody')?.textContent).toContain('ORD-001')
  expect(window.document.querySelector('#hangyu-order-list .pagination')?.textContent).toContain('3')
  const next = [...window.document.querySelectorAll('#hangyu-order-list .pagination button')]
    .find(button => button.textContent === '下一页')
  if (!next) throw new Error('未显示下一页按钮')
  next.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  expect(send).toHaveBeenCalledWith({ type: 'hangyu-manufacturing-list-request', page: 2,
    keyword: '', sortBy: 'code', sortDir: 'asc' }, 'http://localhost')
  const input = window.document.querySelector<HTMLInputElement>('#hangyu-order-list input')
  if (!input) throw new Error('未显示搜索输入框')
  input.value = 'ORD-025'
  window.document.querySelector('#hangyu-order-list .card-hd button')
    ?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  expect(send).toHaveBeenCalledWith({ type: 'hangyu-manufacturing-list-request', page: 1,
    keyword: 'ORD-025', sortBy: 'code', sortDir: 'asc' }, 'http://localhost')
  window.document.querySelector('#hangyu-order-list [data-hangyu-sort="quantity"]')
    ?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  expect(send).toHaveBeenCalledWith({ type: 'hangyu-manufacturing-list-request', page: 1,
    keyword: 'ORD-025', sortBy: 'quantity', sortDir: 'asc' }, 'http://localhost')
  dom.window.close()
})

it('原设备抽屉显示后台设备档案，缺少的任务参数给出待接入提示', () => {
  const root = new URL('../demo/manufacturing/', import.meta.url)
  const html = readFileSync(new URL('index.html', root), 'utf8')
  const script = readFileSync(new URL('equipment-detail.js', root), 'utf8')
  const dom = new JSDOM(html, {
    runScripts: 'outside-only', url: 'http://localhost/yuanshu-hangyu/manufacturing/index.html',
    referrer: 'http://localhost/workspace',
  })
  const { window } = dom
  window.eval(script)
  window.dispatchEvent(new window.MessageEvent('message', {
    source: window.parent, origin: 'http://localhost',
    data: { type: 'hangyu-manufacturing-snapshot', payload: { dataset_version: 1, equipment: [{
      code: 'EQ-BODY-01', name: '成形压机', type: 'BODY', status: 'broken', workshop: 'LINE-A',
    }] }, scenarios: [{ domain: 'equipment', data_kind: 'simulation', dataset_version: 1,
      payload: { records: [{ equipment_id: 'EQ-BODY-01', current_task: 'WO-003-02',
        home_line: 'LINE-A', calendar_id: 'CAL-LATE', process_2_r2_allowed: false }] } }] },
  }))
  expect(window.document.getElementById('eq-body')?.textContent).toContain('成形压机')
  expect(window.document.getElementById('eq-body')?.textContent).toContain('WO-003-02')
  expect(window.document.getElementById('eq-body')?.textContent).toContain('非实时 MES 状态')
  dom.window.close()
})
