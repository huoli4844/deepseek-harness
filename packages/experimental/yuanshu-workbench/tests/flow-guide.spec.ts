/** 流程引导证据回归：候选不是授权，匹配来自正式能力，成功事件监听不影响业务结果。 */
import { expect, it, vi } from 'vitest'
import { bindingFor, nodeMatches, projectContext, successFromRecord } from '../src/plugins/yuanshu-business-flow-guide/viewmodel.ts'
import { onBusinessSuccess, publishBusinessSuccess } from '../src/plugins/yuanshu-business-flow-guide/success-events.ts'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
const event = { id: 'event', session: 'session', method: 'POST', path: '/api/v1/apps/shaoshi/arrivals',
  title: '到货单', recordId: '42', receiptField: 'id', pathParams: {} }
it('后台候选即使声称可执行也不能替代原业务条件校验，未知不能升级为完成', () => {
  const result = projectContext('procurement', { observation: 'partial_or_unknown', completion: 'completed',
    nextSteps: [{ action: '检验', eligibility: 'allowed', condition: '需检验', requirement: 'conditional' }], truncated: true })
  expect(result.state).toBe('partial_or_unknown')
  expect(result.truncated).toBe(true)
  expect(result.candidates).toEqual([expect.objectContaining({ eligibility: 'unknown', requiresRecheck: true, condition: '需检验' })])
  expect(result).not.toHaveProperty('completion')
  expect(projectContext('x', { observation: 'unknown', records: [] }).state).toBe('unknown')
})
it('原始能力方法路径必须精确匹配，标题匹配只缩小候选', () => {
  expect(nodeMatches({ label: '到货登记' }, '到货单')).toBe(true)
  const node = { node: { key: 'arrival', tables: ['qwh_arrivals'] },
    capabilities: [{ method: 'POST', path: event.path }] }
  expect(bindingFor('procurement', node, event)).toMatchObject({ flowKey: 'procurement', tables: ['qwh_arrivals'] })
  expect(bindingFor('procurement', node, { ...event, method: 'PUT' })).toBeUndefined()
})
it('读取预算裁剪后显式标记不完整', () => {
  const result = projectContext('x', { observation: 'observed', records: Array.from({ length: 80 }, (_, id) => ({ id })) })
  expect(result.records).toHaveLength(64)
  expect(result.truncated).toBe(true)
})
it('持久化回执严格解析，纯对话文本不能变成成功事件', () => {
  expect(successFromRecord(event)).toEqual(event)
  expect(successFromRecord('已成功保存')).toBeUndefined()
  expect(successFromRecord({ ...event, method: 'GET' })).toBeUndefined()
})
it('监听隔离于当前运行时且失败不改变保存结果，注销后不再收到通知', () => {
  const forms = new BusinessForms(new WorkRecords('https://test.invalid'))
  const listener = vi.fn(), other = new BusinessForms(new WorkRecords('https://test.invalid'))
  const remove = onBusinessSuccess(forms, listener)
  onBusinessSuccess(forms, () => { throw new Error('引导故障') })
  expect(() => { publishBusinessSuccess(other, event) }).not.toThrow()
  expect(listener).not.toHaveBeenCalled()
  expect(() => { publishBusinessSuccess(forms, event) }).not.toThrow()
  expect(listener).toHaveBeenCalledOnce()
  remove(); publishBusinessSuccess(forms, event)
  expect(listener).toHaveBeenCalledOnce()
})
