/** 人力待办贡献测试：按后台归属字段提交当前员工的有效待办，受限时不输出伪造事项，跳转目标为人力工作台。 */
import { expect, it } from 'vitest'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { createHumanMyWorkContribution, humanMyWorkData } from '../src/client/modules/human-center/human-my-work.ts'
import { createHumanMyWorkSource, type HumanMyWorkSnapshot } from '../src/client/modules/human-center/human-my-work-source.ts'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

function schemaOf(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(statusLabels), statusLabels,
    fields: ['employee_id', 'offboarding_no', 'interview_no', 'scheduled_at', 'application_id',
      'interviewer_user_id', 'task_no', 'title', 'deadline', 'owner_user_id'].map(name => ({
      name, title: name, type: 'string', widget: 'input', enumLabels: {},
    })),
  }
}

const schemaMap: Readonly<Record<string, HrResourceSchema>> = {
  offboardings: schemaOf('离职单', 'status', { PENDING: '待审批' }),
  interviews: schemaOf('面试安排', 'status', { SCHEDULED: '已安排', COMPLETED: '已完成' }),
  'payroll-variance-tasks': schemaOf('工资差异处理', 'status', { pending: '待处理', completed: '已完成' }),
}
const rows = {
  offboardings: [{ id: 1, offboarding_no: 'OFF-1', status: 'PENDING', last_work_date: '2026-12-20' }],
  interviews: [{ id: 31, interview_no: 'ITV-1', status: 'SCHEDULED', scheduled_at: '2026-12-24T10:00:00+08:00',
    interviewer_user_id: 7, _reference_labels: { application_id: '吴十', interviewer_user_id: '孙宇' } }],
  'payroll-variance-tasks': [{ id: 51, task_no: 'VT-1', title: '差异任务A', status: 'pending',
    deadline: '2026-12-23T18:00:00+08:00', owner_user_id: 7, _reference_labels: { owner_user_id: '张磊' } }],
}
const snapshot: HumanMyWorkSnapshot = {
  schemaState: 'ready', schemaMap, rows, readyCount: 8, deniedCount: 0, failureCount: 0,
  identity: { state: 'ready', userId: 7, permissions: null },
}

it('只提交当前员工归属的人力待办，并指向人力工作台', async () => {
  const source = createHumanMyWorkContribution(async () => snapshot, () => '2026-12-24')
  expect(source.panelId).toBe('yuanshu-human-center')
  expect(source.openLabel).toBe('打开人力工作台')
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('ready')
  const titles = result.items.map(item => item.title)
  expect(titles).toContain('吴十')
  expect(titles).toContain('差异任务A')
  expect(titles.some(title => title.includes('OFF-1'))).toBe(false)
  expect(result.items.map(item => item.status)).toEqual(['面试待跟进', '工资差异处理'])
  expect(result.summary).toContain('共 2 项')
})

it('身份或字段契约受限以及来源失败时返回对应状态且不输出待办', () => {
  const denied = humanMyWorkData({ ...snapshot, identity: { state: 'denied' } }, '2026-12-24')
  expect(denied.state).toBe('denied')
  expect(denied.items).toEqual([])
  expect(denied.deniedText).toContain('个人人力待办暂不可用')

  const schemaDenied = humanMyWorkData({ ...snapshot, schemaState: 'denied' }, '2026-12-24')
  expect(schemaDenied.state).toBe('denied')
  const noReady = humanMyWorkData({ ...snapshot, readyCount: 0, failureCount: 1 }, '2026-12-24')
  expect(noReady.state).toBe('failure')
})

it('数据源将字段契约拒绝映射为受限状态并统计各单据来源失败', async () => {
  const source = createHumanMyWorkSource({
    loadSchema: async () => { throw new BusinessReadError(403) },
    loadRows: async (resource) => {
      if (resource === 'interviews') return []
      throw new BusinessReadError(403)
    },
    readAccess: async () => ({ state: 'ready', userId: 7, permissions: null }),
  })
  const result = await source(new AbortController().signal)
  expect(result.schemaState).toBe('denied')
  expect(result.readyCount).toBe(1)
  expect(result.deniedCount).toBe(7)
})
