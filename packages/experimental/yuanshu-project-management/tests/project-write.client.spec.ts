/** 项目专题写操作纯函数验证：字段白名单、必填预填、字典降级、数值校验与缺字段边界。 */
import { expect, it } from 'vitest'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import {
  isProjectCreateResource, isProjectWriteResource, PROJECT_CREATE_LABELS, PROJECT_WRITE_LABELS,
  projectCreateAvailability, projectWriteAvailability,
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
  expect(PROJECT_WRITE_LABELS).toEqual({
    tasks: '更新任务', risks: '更新风险', changes: '处理变更', gates: '更新门禁',
    milestones: '更新里程碑', deliveries: '更新交付', acceptances: '更新验收',
  })
  expect(PROJECT_CREATE_LABELS).toEqual({
    tasks: '新增任务', risks: '新增风险', changes: '新增变更', gates: '新增门禁',
    milestones: '新增里程碑', deliveries: '新增交付', acceptances: '新增验收',
  })
  expect(isProjectWriteResource('tasks')).toBe(true)
  expect(isProjectWriteResource('milestones')).toBe(true)
  expect(isProjectWriteResource('deliveries')).toBe(true)
  expect(isProjectWriteResource('acceptances')).toBe(true)
  expect(isProjectCreateResource('milestones')).toBe(true)
  expect(isProjectCreateResource('tasks')).toBe(true)
  expect(isProjectCreateResource('acceptances')).toBe(true)
  expect(reasonOf(projectWriteAvailability('deliveries', 'P001', { id: 1 }, {}))).toContain('交付物')
  expect(reasonOf(projectWriteAvailability('milestones', 'P001', { id: 1 }, {}))).toContain('名称')
  expect(reasonOf(projectWriteAvailability('tasks', 'bad/code', { id: 1, name: '任务' }, {}))).toContain('项目编码')
  expect(reasonOf(projectWriteAvailability('tasks', 'P001', { name: '缺少标识' }, {}))).toContain('有效编号')
  expect(reasonOf(projectWriteAvailability('tasks', 'P001', { id: 1 }, {}))).toContain('任务名称')
  expect(reasonOf(projectWriteAvailability('risks', 'P001', { id: 1 }, {}))).toContain('标题')
  expect(reasonOf(projectWriteAvailability('changes', 'P001', { id: 1 }, {}))).toContain('标题')
  expect(reasonOf(projectWriteAvailability('gates', 'P001', { id: 1, gate_code: 'G-03', gate_name: '门禁' }, {})))
    .toContain('门禁序号')
  expect(actionOf(projectWriteAvailability('tasks', 'P001', { id: 1, name: '任务' }, {}))
    .note).not.toContain('契约')
})

it('任务、风险、变更、门禁与验收支持新建，验收记录支持更新', () => {
  const task = actionOf(projectCreateAvailability('tasks', 'P001', taskDicts))
  expect(task).toMatchObject({
    path: '/api/v1/apps/shaoshi/projects/P001/tasks', method: 'POST',
    permission: 'shaoshi.business.project.tasks:create',
  })
  expect(task.buildBody({ name: '新增任务', status: 'in_progress', progress_percent: '10' }))
    .toEqual({ name: '新增任务', status: 'in_progress', progress_percent: 10 })
  expect(() => task.buildBody({ name: ' ' })).toThrow('任务名称不能为空')

  const risk = actionOf(projectCreateAvailability('risks', 'P001', {
    ss_project_risk_status: { open: '待处理' },
  }))
  expect(risk).toMatchObject({
    path: '/api/v1/apps/shaoshi/projects/P001/risks', method: 'POST',
    permission: 'shaoshi.business.project.risks:create',
  })
  expect(risk.fields.find(field => field.name === 'title')).toMatchObject({ required: true })
  expect(() => risk.buildBody({ title: '' })).toThrow('风险事项不能为空')

  const change = actionOf(projectCreateAvailability('changes', 'P001', {
    ss_project_change_status: { pending: '待审批' },
  }))
  expect(change.permission).toBe('shaoshi.business.project.changes:create')
  expect(() => change.buildBody({ title: '变更', impact_schedule_days: '2.5' }))
    .toThrow('影响工期（天）需填写整数')

  const gate = actionOf(projectCreateAvailability('gates', 'P001', {
    shaoshi_gate_status: { pending: '待评审' },
  }))
  expect(gate.permission).toBe('shaoshi.business.project.gates:create')
  expect(gate.fields.filter(field => field.required === true).map(field => field.name))
    .toEqual(['gate_code', 'gate_name', 'gate_seq'])
  expect(() => gate.buildBody({ gate_code: 'G-01', gate_name: '评审', gate_seq: '' }))
    .toThrow('门禁序号不能为空')

  const acceptance = actionOf(projectCreateAvailability('acceptances', 'P001', {
    ss_project_acceptance_status: { pending: '待验收' },
    ss_project_acceptance_result: { passed: '通过' },
  }))
  expect(acceptance).toMatchObject({
    path: '/api/v1/apps/shaoshi/projects/P001/acceptances', method: 'POST',
    permission: 'shaoshi.business.service.acceptances:create',
  })
  expect(acceptance.buildBody({ status: 'pending', result: 'passed', customer_signer: '客户甲', remark: '' }))
    .toEqual({ status: 'pending', result: 'passed', customer_signer: '客户甲' })

  const acceptanceUpdate = actionOf(projectWriteAvailability('acceptances', 'P001', {
    id: 5, customer_signer: '客户甲', status: 'pending', result: 'passed',
  }, {
    ss_project_acceptance_status: { pending: '待验收' },
    ss_project_acceptance_result: { passed: '通过' },
  }))
  expect(acceptanceUpdate).toMatchObject({
    path: '/api/v1/apps/shaoshi/projects/P001/acceptances/5', method: 'PUT',
    permission: 'shaoshi.business.service.acceptances:update',
  })
  expect(acceptanceUpdate.initialValues).toMatchObject({ customer_signer: '客户甲', status: 'pending', result: 'passed' })
})

it('里程碑与交付支持更新和新建，字段来自契约并校验必填与数值', () => {
  const milestone = actionOf(projectWriteAvailability('milestones', 'P001', {
    id: 4, name: '样件验证', status: 'pending', plan_date: '2026-12-20T00:00:00Z',
    progress_percent: 40, owner_user_id: 8, is_critical: true, sort_order: 2,
  }, { ss_project_milestone_status: { pending: '待完成', completed: '已完成' } }))
  expect(milestone.path).toBe('/api/v1/apps/shaoshi/projects/P001/milestones/4')
  expect(milestone.permission).toBe('shaoshi.business.project.milestones:update')
  expect(milestone.fields.find(field => field.name === 'status')?.options).toEqual([
    { value: 'pending', label: '待完成' }, { value: 'completed', label: '已完成' },
  ])
  expect(milestone.initialValues).toMatchObject({
    name: '样件验证', status: 'pending', plan_date: '2026-12-20', progress_percent: '40', is_critical: true,
  })
  expect(milestone.buildBody({ name: '样件验证', status: 'completed', progress_percent: '100', is_critical: true }))
    .toEqual({ name: '样件验证', status: 'completed', progress_percent: 100, is_critical: true })
  expect(() => milestone.buildBody({ name: '里程碑', owner_user_id: '0' })).toThrow('负责人用户标识不能小于 1')

  const milestoneCreate = actionOf(projectCreateAvailability('milestones', 'P001', {}))
  expect(milestoneCreate).toMatchObject({
    path: '/api/v1/apps/shaoshi/projects/P001/milestones', method: 'POST',
    permission: 'shaoshi.business.project.milestones:create',
  })
  expect(() => milestoneCreate.buildBody({ name: '' })).toThrow('里程碑名称不能为空')

  const delivery = actionOf(projectWriteAvailability('deliveries', 'P001', {
    id: 6, deliverables: '样机及检测报告', customer_receiver: '客户甲', status: 'pending',
    planned_date: '2026-12-25', actual_date: '2026-12-26', acceptance_id: 12,
  }, { ss_project_delivery_status: { pending: '待交付', delivered: '已交付' } }))
  expect(delivery.path).toBe('/api/v1/apps/shaoshi/projects/P001/deliveries/6')
  expect(delivery.permission).toBe('shaoshi.business.service.deliveries:update')
  expect(delivery.buildBody({ deliverables: '样机及检测报告', customer_receiver: '客户甲',
    status: 'delivered', acceptance_id: '12', actual_date: '2026-12-26' })).toEqual({
    deliverables: '样机及检测报告', customer_receiver: '客户甲', status: 'delivered',
    acceptance_id: 12, actual_date: '2026-12-26',
  })
  expect(() => delivery.buildBody({ deliverables: '样机', customer_receiver: '' })).toThrow('客户接收人不能为空')

  const deliveryCreate = actionOf(projectCreateAvailability('deliveries', 'P001', {}))
  expect(deliveryCreate).toMatchObject({
    path: '/api/v1/apps/shaoshi/projects/P001/deliveries', method: 'POST',
    permission: 'shaoshi.business.service.deliveries:create',
  })
})
