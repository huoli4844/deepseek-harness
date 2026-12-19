/** 项目专题写操作纯函数验证：字段白名单、必填预填、字典降级、数值校验与缺字段边界。 */
import { expect, it } from 'vitest'
import type { BusinessWriteAction } from '../src/client/shared/business-write.ts'
import {
  isProjectWriteResource, PROJECT_WRITE_LABELS, projectWriteAvailability,
} from '../src/client/modules/platform-home/project-write.ts'

function actionOf(result: ReturnType<typeof projectWriteAvailability>): BusinessWriteAction {
  if (result === undefined || !('action' in result)) throw new Error('预期返回可执行写操作')
  return result.action
}

function reasonOf(result: ReturnType<typeof projectWriteAvailability>): string {
  if (result === undefined || !('reason' in result)) throw new Error('预期返回不可更新原因')
  return result.reason
}

const taskDicts = {
  ss_project_task_status: { in_progress: '进行中', done: '已完成' },
  ss_project_risk_level: { low: '低', high: '高' },
}

it('任务更新只使用已确认字段，名称必填预填，状态选项来自正式字典', () => {
  const action = actionOf(projectWriteAvailability('tasks', 'PRJ-2026-007', {
    id: 3, name: '电机样机装配', status: 'in_progress', progress_percent: 60, description: '装配中',
    plan_start: '2026-12-01', plan_end: '2026-12-10', risk_level: 'low',
  }, taskDicts))
  expect(action.path).toBe('/api/v1/apps/shaoshi/projects/PRJ-2026-007/tasks/3')
  expect(action.method).toBe('PUT')
  expect(action.permission).toBe('shaoshi.business.project.tasks:update')
  expect(action.fields.map(field => field.name)).toEqual([
    'name', 'status', 'progress_percent', 'description', 'plan_start', 'plan_end', 'risk_level',
  ])
  expect(action.fields.find(field => field.name === 'name')).toMatchObject({ type: 'text', required: true })
  expect(action.fields.find(field => field.name === 'status')?.options).toEqual([
    { value: 'in_progress', label: '进行中' }, { value: 'done', label: '已完成' },
  ])
  expect(action.initialValues).toMatchObject({
    name: '电机样机装配', status: 'in_progress', progress_percent: '60', plan_end: '2026-12-10',
  })
  expect(action.buildBody({
    name: '电机样机装配', status: 'done', progress_percent: '80', description: '完成装配',
    plan_start: '', plan_end: '2026-12-10', risk_level: 'low',
  })).toEqual({
    name: '电机样机装配', status: 'done', progress_percent: 80, description: '完成装配',
    plan_end: '2026-12-10', risk_level: 'low',
  })
  expect(() => action.buildBody({ name: '任务', progress_percent: 'abc' })).toThrow('进度（%）需填写数字')
  expect(() => action.buildBody({ name: '任务', progress_percent: '-1' })).toThrow('进度（%）不能小于 0')
  expect(() => action.buildBody({ name: '  ' })).toThrow('任务名称不能为空')
})

it('风险与变更更新要求标题预填，变更影响工期按整数提交', () => {
  const risk = actionOf(projectWriteAvailability('risks', 'P001', {
    id: 7, title: '交付风险', status: 'open', risk_level: 'high',
    mitigation_plan: '提前备料', deadline: '2026-12-20', description: '供应商延期', impact: '影响交付',
  }, {
    ss_project_risk_status: { open: '待处理', closed: '已关闭' },
    ss_project_risk_level: { low: '低', high: '高' },
  }))
  expect(risk.path).toBe('/api/v1/apps/shaoshi/projects/P001/risks/7')
  expect(risk.permission).toBe('shaoshi.business.project.risks:update')
  expect(risk.fields.find(field => field.name === 'title')).toMatchObject({ type: 'text', required: true })
  expect(risk.initialValues).toMatchObject({ title: '交付风险', mitigation_plan: '提前备料', deadline: '2026-12-20' })
  expect(risk.buildBody({ title: '交付风险', status: 'closed', risk_level: 'low', impact: '已缓解' })).toEqual({
    title: '交付风险', status: 'closed', risk_level: 'low', impact: '已缓解',
  })

  const change = actionOf(projectWriteAvailability('changes', 'P001', {
    id: 9, title: '交付节点调整', status: 'pending', reason: '排期冲突', impact_scope: '交付',
    description: '调整节点', impact_schedule_days: '3',
  }, { ss_project_change_status: { pending: '待审批', approved: '已批准' } }))
  expect(change.path).toBe('/api/v1/apps/shaoshi/projects/P001/changes/9')
  expect(change.permission).toBe('shaoshi.business.project.changes:update')
  expect(change.fields.find(field => field.name === 'title')).toMatchObject({ required: true })
  expect(change.initialValues).toMatchObject({ title: '交付节点调整', impact_schedule_days: '3' })
  expect(change.buildBody({
    title: '交付节点调整', status: 'approved', reason: '排期冲突', impact_scope: '交付',
    description: '调整节点', impact_schedule_days: '5',
  })).toEqual({
    title: '交付节点调整', status: 'approved', reason: '排期冲突', impact_scope: '交付',
    description: '调整节点', impact_schedule_days: 5,
  })
  expect(() => change.buildBody({ title: '变更', impact_schedule_days: '1.5' })).toThrow('影响工期（天）需填写整数')
})

it('门禁更新预填必填项并使用门禁状态字典，缺失字典时降级为原值文本输入', () => {
  const gate = actionOf(projectWriteAvailability('gates', 'P001', {
    id: 11, gate_code: 'G-03', gate_name: '样件评审门禁', gate_seq: 3, gate_status: 'pending',
    review_decision: '通过', review_minutes: '纪要', actual_date: '2026-12-22',
  }, { shaoshi_gate_status: { pending: '待评审', passed: '通过' } }))
  expect(gate.path).toBe('/api/v1/apps/shaoshi/projects/P001/gates/11')
  expect(gate.permission).toBe('shaoshi.business.project.gates:update')
  expect(gate.fields.filter(field => field.required === true).map(field => field.name)).toEqual([
    'gate_code', 'gate_name', 'gate_seq',
  ])
  expect(gate.fields.find(field => field.name === 'gate_status')?.options).toEqual([
    { value: 'pending', label: '待评审' }, { value: 'passed', label: '通过' },
  ])
  expect(gate.initialValues).toMatchObject({
    gate_code: 'G-03', gate_name: '样件评审门禁', gate_seq: '3', gate_status: 'pending', review_minutes: '纪要',
  })
  expect(gate.buildBody({
    gate_code: 'G-03', gate_name: '样件评审门禁', gate_seq: '3', gate_status: 'passed',
    review_decision: '通过', review_minutes: '评审通过', actual_date: '2026-12-22',
  })).toEqual({
    gate_code: 'G-03', gate_name: '样件评审门禁', gate_seq: 3, gate_status: 'passed',
    review_decision: '通过', review_minutes: '评审通过', actual_date: '2026-12-22',
  })
  expect(() => gate.buildBody({ gate_code: 'G-03', gate_name: '门禁', gate_seq: '2.5' }))
    .toThrow('门禁序号需填写整数')

  const degraded = actionOf(projectWriteAvailability('risks', 'P001', {
    id: 8, title: '风险标题', status: 'open',
  }, {}))
  const statusField = degraded.fields.find(field => field.name === 'status')
  expect(statusField).toMatchObject({ type: 'text', label: '状态（字典暂不可用）' })
  expect(statusField?.options).toBeUndefined()
  expect(degraded.initialValues?.status).toBe('open')
})

it('缺少记录标识、项目编码或必填字段时不提供动作，只返回具体原因', () => {
  expect(PROJECT_WRITE_LABELS).toEqual({ tasks: '更新任务', risks: '更新风险', changes: '处理变更', gates: '更新门禁' })
  expect(isProjectWriteResource('tasks')).toBe(true)
  expect(isProjectWriteResource('milestones')).toBe(false)
  expect(projectWriteAvailability('deliveries', 'P001', { id: 1 }, {})).toBeUndefined()
  expect(reasonOf(projectWriteAvailability('tasks', 'bad/code', { id: 1, name: '任务' }, {}))).toContain('项目编码')
  expect(reasonOf(projectWriteAvailability('tasks', 'P001', { name: '缺少标识' }, {}))).toContain('有效标识')
  expect(reasonOf(projectWriteAvailability('tasks', 'P001', { id: 1 }, {}))).toContain('任务名称')
  expect(reasonOf(projectWriteAvailability('risks', 'P001', { id: 1 }, {}))).toContain('标题')
  expect(reasonOf(projectWriteAvailability('changes', 'P001', { id: 1 }, {}))).toContain('标题')
  expect(reasonOf(projectWriteAvailability('gates', 'P001', { id: 1, gate_code: 'G-03', gate_name: '门禁' }, {})))
    .toContain('gate_seq')
})
