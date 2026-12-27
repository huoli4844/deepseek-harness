/** 员工生命周期阶段投影测试：验证阶段分组、焦点指标、员工时间线与助手上下文。 */
import { expect, it } from 'vitest'
import { hrAssistantPrompt, hrStageBoard } from '../src/client/modules/human-center/hr-stage-viewmodel.ts'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'

const raw = {
  stages: [
    { status: 'PENDING_ONBOARD', count: 2 },
    { status: 'PROBATION', count: 7 },
    { status: 'REGULAR', count: 33 },
    { status: 'CHANGING', count: 1 },
    { status: 'RESIGNING', count: 2 },
  ],
  metrics: {
    'probation-overdue': 3,
    'probation-due-month': 2,
    'contract-due-60': 5,
    'changes-month': 1,
    'departures-month': 1,
  },
  lifecycle: {
    tenure: [],
    events: [
      { id: 1, employee_id: 1024, status: 'PROBATION', event_date: '2026-12-15T10:00:00Z' },
      { id: 2, employee_id: 2051, status: 'PENDING_ONBOARD', event_date: '2026-12-22T09:00:00Z' },
      { id: 3, employee_id: 871, status: 'RESIGNING', event_date: '2026-12-19T09:00:00Z' },
    ],
  },
}

it('按生命周期阶段生成员工对象、焦点入口与阶段关注', () => {
  const board = hrStageBoard(humanBoard(raw), [{ resource: 'onboarding-tasks', total: 12, state: 'ready' }])
  expect(board.focuses.map(focus => [focus.key, focus.value])).toEqual([
    ['probation-overdue', '3 人'], ['contract-due', '5 份'], ['probation-due', '2 人'], ['exit-resigning', '2 人'],
  ])
  expect(board.stages.map(stage => stage.key)).toEqual(['onboarding', 'probation', 'regular', 'changing', 'exit'])
  const probation = board.stages.find(stage => stage.key === 'probation')
  expect(probation?.count).toBe('7')
  expect(probation?.highlight).toContain('试用期评估逾期 3 人')
  expect(probation?.highlight).toContain('本月待转正 2 人')
  expect(probation?.people.map(person => person.title)).toEqual(['员工 #1024'])
  expect(board.stages.find(stage => stage.key === 'onboarding')?.highlight).toContain('入职任务 12 条')
  expect(board.stages.find(stage => stage.key === 'exit')?.people.map(person => person.title)).toEqual(['员工 #871'])
})

it('员工详情生成生命周期时间线、阶段证据与助手上下文', () => {
  const board = hrStageBoard(humanBoard(raw))
  const person = board.stages.find(stage => stage.key === 'probation')?.people[0]
  if (person === undefined) throw new Error('缺少试用期员工')
  expect(person.detail.title).toBe('员工 #1024')
  expect(person.detail.timeline.map(step => step.state)).toEqual(['done', 'current', 'todo', 'todo', 'todo'])
  expect(person.detail.timeline[1]?.label).toBe('试用期')
  expect(person.detail.evidence.map(item => item.title)).toContain('阶段关注')
  expect(person.detail.actions[0]).toMatchObject({ tab: 'employee', resource: 'probation-reviews' })
  const onboarding = board.stages.find(stage => stage.key === 'onboarding')?.people[0]
  expect(onboarding?.detail.actions.map(action => [action.tab, action.resource]))
    .toEqual([['employee', 'onboarding-tasks']])
  expect(hrAssistantPrompt(person.detail, '下一步做什么')).toContain('员工 #1024')
  expect(person.detail.assistantPrompts).toContain('生成试用期评估跟进摘要')
})

it('阶段没有最近事件时提供阶段汇总详情而不是编造员工', () => {
  const board = hrStageBoard(humanBoard(raw))
  const regular = board.stages.find(stage => stage.key === 'regular')
  expect(regular?.people).toEqual([])
  expect(regular?.detail.title).toBe('在职合同阶段')
  expect(regular?.detail.status).toBe('33 人')
  expect(regular?.detail.evidence[0]?.title).toBe('阶段关注')
  expect(regular?.detail.timeline[2]?.state).toBe('current')
})

it('同一员工跨多条变更只保留最新状态并优先展示成员姓名', () => {
  const board = humanBoard({
    lifecycle: {
      events: [
        { id: 1, employee_id: 65, status: 'REGULAR', event_date: '2026-12-24 11:14' },
        { id: 1, employee_id: 65, status: 'CHANGING', event_date: '2026-12-24 11:13' },
        { id: 2, employee_id: 1024, status: 'PROBATION', event_date: '2026-12-15 10:00' },
      ],
    },
  }, new Map([[65, '韦凌飞'], [1024, '张三']]))
  const stages = hrStageBoard(board).stages
  expect(stages.find(stage => stage.key === 'regular')?.people.map(person => person.title)).toEqual(['韦凌飞'])
  expect(stages.find(stage => stage.key === 'changing')?.people).toEqual([])
  expect(stages.find(stage => stage.key === 'probation')?.people.map(person => person.title)).toEqual(['张三'])
})
