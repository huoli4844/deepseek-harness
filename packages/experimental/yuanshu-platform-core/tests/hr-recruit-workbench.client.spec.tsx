// @vitest-environment jsdom
/** 招聘与配置工作台：验证 KPI、招聘漏斗、待办、渠道分布与本周面试只使用真实单据字段。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { HrRecordRow, HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const mocks = vi.hoisted(() => ({ useHrOverviewRows: vi.fn() }))
vi.mock('../src/client/modules/human-center/useHrOverviewRows.ts', () => ({
  useHrOverviewRows: mocks.useHrOverviewRows,
  overviewPartNotice: () => undefined,
}))
vi.mock('../src/client/charts/ChartView.tsx', () => ({
  ChartView: ({ spec }: { readonly spec: { readonly kind: string; readonly title: string } }) =>
    <div role="img" aria-label={spec.title} data-kind={spec.kind} />,
}))

import { HrRecruitWorkbench } from '../src/client/modules/human-center/HrRecruitWorkbench.tsx'
import { hrRecruitWorkbench } from '../src/client/modules/human-center/hr-recruit-workbench-viewmodel.ts'

function schemaOf(title: string, statusField: string, states: readonly string[],
  labels: Readonly<Record<string, string>>, extraFields: readonly string[] = []): HrResourceSchema {
  return {
    title, description: '', statusField, states, statusLabels: labels,
    fields: ['candidate_id', 'offer_no', 'interview_no', 'application_id', 'scheduled_at',
      'interviewer_user_id', 'planned_start_date', 'source', ...extraFields].map(name => ({
      name, title: name, type: 'string', widget: 'input', enumLabels: {},
    })),
  }
}

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  candidates: schemaOf('候选人', 'status', ['CANDIDATE', 'CLOSED'], { CANDIDATE: '候选人', CLOSED: '已关闭' }),
  applications: schemaOf('岗位应聘记录', 'status', ['APPLIED', 'FIRST_INTERVIEW', 'PASSED', 'REJECTED'],
    { APPLIED: '已投递', FIRST_INTERVIEW: '一面', PASSED: '已通过', REJECTED: '已淘汰' }),
  interviews: schemaOf('面试安排', 'status', ['SCHEDULED', 'COMPLETED'], { SCHEDULED: '已安排', COMPLETED: '已完成' }),
  offers: schemaOf('录用单', 'status', ['PENDING_APPROVAL', 'APPROVED', 'ONBOARDED'],
    { PENDING_APPROVAL: '待审批', APPROVED: '已批准', ONBOARDED: '已入职' }),
}

const rows: Readonly<Record<string, readonly HrRecordRow[]>> = {
  candidates: [
    { id: 1, name: '张三', source: '内推' },
    { id: 2, name: '李四', source: '招聘网站' },
    { id: 3, name: '王五', source: '内推' },
    { id: 4, name: '赵六', source: '' },
  ],
  applications: [
    { id: 11, application_no: 'AP-1', status: 'PASSED', _reference_labels: { candidate_id: '张三' } },
    { id: 12, application_no: 'AP-2', status: 'FIRST_INTERVIEW', _reference_labels: { candidate_id: '李四' } },
    { id: 13, application_no: 'AP-3', status: 'PASSED', _reference_labels: { candidate_id: '王五' } },
  ],
  interviews: [
    { id: 21, interview_no: 'ITV-1', status: 'SCHEDULED', scheduled_at: '2026-12-26T10:00:00+08:00',
      _reference_labels: { application_id: '张三', interviewer_user_id: '孙宇' } },
    { id: 22, interview_no: 'ITV-2', status: 'COMPLETED', scheduled_at: '2026-12-26T14:00:00+08:00' },
    { id: 23, interview_no: 'ITV-3', status: 'SCHEDULED', scheduled_at: '2027-02-01T10:00:00+08:00' },
  ],
  offers: [
    { id: 31, offer_no: 'OF-1', status: 'PENDING_APPROVAL', planned_start_date: '2027-01-05',
      _reference_labels: { candidate_id: '张三' } },
    { id: 32, offer_no: 'OF-2', status: 'ONBOARDED', planned_start_date: '2026-12-20',
      _reference_labels: { candidate_id: '李四' } },
  ],
}

afterEach(() => { cleanup(); mocks.useHrOverviewRows.mockReset() })

it('从真实单据派生招聘 KPI、漏斗、待办、渠道与本周面试', () => {
  const model = hrRecruitWorkbench({ rows, schemaMap, today: '2026-12-24' })
  expect(model.kpis.map(kpi => `${kpi.label}:${kpi.value}`)).toEqual([
    '在库候选人:4', '应聘记录:3', '待面试:2', '待处理录用单:1',
  ])
  expect(model.funnel).toMatchObject({ kind: 'funnel', title: '招聘漏斗', unit: '人' })
  if (model.funnel?.kind === 'funnel') {
    expect(model.funnel.items).toEqual([
      { name: '一面', value: 1 }, { name: '已通过', value: 2 },
    ])
  }
  expect(model.channels).toEqual([
    { name: '内推', count: 2, share: '50.0%' },
    { name: '招聘网站', count: 1, share: '25.0%' },
    { name: '未填写', count: 1, share: '25.0%' },
  ])
  expect(model.channelNote).toBeUndefined()
  expect(model.todo.map(item => `${item.type}:${item.object}`)).toEqual([
    '面试待跟进:张三', '录用单待处理:张三', '面试待跟进:ITV-3',
  ])
  expect(model.todoCount).toBe(3)
  expect(model.interviews.map(item => item.title)).toEqual(['张三'])
  expect(model.interviews[0]?.detail).toContain('面试时间 2026-12-26 10:00')
  expect(model.interviews[0]?.detail).toContain('面试官 孙宇')
})

it('资源缺失或候选人未填来源时不编造数值', () => {
  const empty = hrRecruitWorkbench({ rows: {}, schemaMap, today: '2026-12-24' })
  expect(empty.kpis.every(kpi => kpi.value === undefined)).toBe(true)
  expect(empty.funnel).toBeUndefined()
  expect(empty.todo).toEqual([])
  expect(empty.channels).toEqual([])
  expect(empty.channelNote).toBeUndefined()
  const missingSource = hrRecruitWorkbench({
    rows: { candidates: [{ id: 1, name: '张三', source: '' }] }, schemaMap, today: '2026-12-24',
  })
  expect(missingSource.channels).toEqual([{ name: '未填写', count: 1, share: '100.0%' }])
  expect(missingSource.channelNote).toBe('候选人尚未填写招聘来源。')
})

it('招聘工作台展示 KPI、招聘漏斗、今日待办、渠道效果与本周面试', () => {
  mocks.useHrOverviewRows.mockReturnValue({
    parts: Object.fromEntries(Object.entries(rows).map(([resource, list]) =>
      [resource, { state: 'ready', rows: list }])),
    loading: false,
    reload: vi.fn(),
  })
  render(<HrRecruitWorkbench schemaMap={schemaMap} today="2026-12-24" />)
  const kpi = screen.getByRole('region', { name: '招聘工作台关键指标' })
  expect(kpi.textContent).toContain('在库候选人')
  expect(kpi.textContent).toContain('4')
  expect(screen.getByRole('img', { name: '招聘漏斗' }).getAttribute('data-kind')).toBe('funnel')
  const todo = screen.getByRole('region', { name: '招聘今日待办' })
  expect(todo.textContent).toContain('共 3 项')
  expect(todo.textContent).toContain('张三')
  const channels = screen.getByRole('region', { name: '渠道效果' })
  expect(channels.textContent).toContain('内推')
  expect(channels.textContent).toContain('50.0%')
  const interviews = screen.getByRole('region', { name: '本周面试' })
  expect(interviews.textContent).toContain('12-26 10:00')
})
