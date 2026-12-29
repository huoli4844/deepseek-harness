/** 项目主档写操作纯函数验证：必填字段、数值校验、预填与字典降级。 */
import { expect, it } from 'vitest'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import {
  PROJECT_BASIC_CREATE_PERMISSION, PROJECT_BASIC_UPDATE_PERMISSION,
  projectBasicAction, projectBasicCreateAvailability, projectBasicUpdateAvailability,
} from '../src/client/modules/platform-home/project-basic-write.ts'

function actionOf(result: ReturnType<typeof projectBasicCreateAvailability>): BusinessWriteAction {
  const action = projectBasicAction(result)
  if (action === undefined) throw new Error('预期返回可执行的写操作')
  return action
}

const dictionaries = {
  shaoshi_stage: { design: '设计', execution: '执行' },
  shaoshi_status_59: { active: '进行中' },
  ss_project_risk_level: { low: '低', high: '高' },
}

it('新建项目校验必填项、编码格式与数值范围，并使用后台字典选项', () => {
  const action = actionOf(projectBasicCreateAvailability(dictionaries))
  expect(action).toMatchObject({
    path: '/api/v1/apps/shaoshi/projects', method: 'POST', permission: PROJECT_BASIC_CREATE_PERMISSION,
  })
  expect(action.fields.find(field => field.name === 'stage')?.options).toEqual([
    { value: 'design', label: '设计' }, { value: 'execution', label: '执行' },
  ])
  expect(action.fields.find(field => field.name === 'customer_id')).toMatchObject({ type: 'number', label: '归属公司（客户标识）' })
  expect(action.buildBody({ code: 'P001', name: '新项目', manager_user_id: '8', customer_id: '263', budget_amount: '1000', progress_percent: '0' }))
    .toEqual({ code: 'P001', name: '新项目', manager_user_id: 8, customer_id: 263, budget_amount: 1000, progress_percent: 0 })
  expect(() => action.buildBody({ code: 'P001', name: '新项目', manager_user_id: '8', customer_id: '0' }))
    .toThrow('归属公司（客户标识）不能小于 1')
  expect(() => action.buildBody({ code: 'P001', name: '新项目' })).toThrow('项目经理用户标识不能为空')
  expect(() => action.buildBody({ code: 'P001', name: '新项目', manager_user_id: '0' })).toThrow('不能小于 1')
  expect(() => action.buildBody({ code: 'bad/code', name: '新项目', manager_user_id: '8' })).toThrow('项目编码格式不符合要求')
  expect(() => action.buildBody({ code: 'P001', name: '新项目', manager_user_id: '8', budget_amount: '-1' }))
    .toThrow('预算金额不能小于 0')
})

it('编辑项目预填当前档案字段，缺少档案或负责人标识时返回原因', () => {
  const record = {
    code: 'P001', name: '在管项目', manager_user_id: 8, stage: 'execution', status: 'active', risk_level: 'low',
    start_date: '2026-01-01', end_date: '2026-12-31', budget_amount: 1000, contract_amount: 1200,
    progress_percent: 40, goals: '按期交付', scope: '样机研制', description: '项目说明',
  }
  const action = actionOf(projectBasicUpdateAvailability(record, 'P001', dictionaries))
  expect(action).toMatchObject({
    path: '/api/v1/apps/shaoshi/projects/P001', method: 'PUT', permission: PROJECT_BASIC_UPDATE_PERMISSION,
  })
  expect(action.initialValues).toMatchObject({
    code: 'P001', name: '在管项目', manager_user_id: '8', stage: 'execution', status: 'active', risk_level: 'low',
    start_date: '2026-01-01', budget_amount: '1000', progress_percent: '40', goals: '按期交付',
  })
  expect(action.buildBody({ code: 'P001', name: '更新名称', manager_user_id: '8', stage: 'design' }))
    .toEqual({ code: 'P001', name: '更新名称', manager_user_id: 8, stage: 'design' })
  const missing = projectBasicUpdateAvailability(undefined, 'P001', dictionaries)
  expect(projectBasicAction(missing)).toBeUndefined()
  expect('reason' in missing ? missing.reason : '').toContain('项目档案暂未返回')
  const noManager = projectBasicUpdateAvailability({ code: 'P001', name: '项目', manager_user_id: 0 }, 'P001', dictionaries)
  expect('reason' in noManager ? noManager.reason : '').toContain('项目经理用户标识')
})
