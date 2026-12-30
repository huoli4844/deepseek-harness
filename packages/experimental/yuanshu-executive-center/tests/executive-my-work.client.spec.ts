/** 审批待办贡献测试：提交未完成的审批与人工任务，受限时不输出伪造事项，跳转目标为经营工作台。 */
import { expect, it } from 'vitest'
import { createExecutiveMyWorkContribution } from '../src/client/executive-my-work.ts'
import type { LoadResult, RawApprovals } from '../src/client/model.ts'

const ready: LoadResult<RawApprovals> = {
  state: 'ready',
  data: {
    items: [
      { kind: 'approval', id: 1, title: '采购合同审批', nodeLabel: '采购审批', approver: '李四', status: 'PENDING', executionId: 'EX-1' },
      { kind: 'human', id: 2, title: '人工确认事项', expiresAt: '2026-12-31T18:00:00+08:00' },
    ],
  },
}

it('提交审批与人工任务并指向经营工作台', async () => {
  const source = createExecutiveMyWorkContribution(async () => ready)
  expect(source.panelId).toBe('yuanshu-executive-center')
  expect(source.openLabel).toBe('打开经营工作台')
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('ready')
  expect(result.items.map(item => item.title)).toEqual(['采购合同审批', '人工确认事项'])
  expect(result.items[0]?.status).toBe('审批任务')
  expect(result.items[0]?.summary).toContain('节点 采购审批')
  expect(result.items[0]?.meta).toContain('执行 EX-1')
  expect(result.summary).toContain('2 项')
})

it('审批任务受限或失败时返回对应状态且不输出待办', async () => {
  const denied = await createExecutiveMyWorkContribution(async () => ({ state: 'denied' }))
    .load(new AbortController().signal)
  expect(denied.state).toBe('denied')
  expect(denied.items).toEqual([])
  expect(denied.deniedText).toContain('无权读取审批任务')
  const failure = await createExecutiveMyWorkContribution(async () => ({ state: 'failure' }))
    .load(new AbortController().signal)
  expect(failure.state).toBe('failure')
  expect(failure.items).toEqual([])
})
