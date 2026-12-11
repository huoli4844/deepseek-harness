/** 岗位工作台恢复独立入口：旧业务页面不会夺走主面板焦点。 */
import { expect, it } from 'vitest'
import { workbenchLanding } from '../src/client/app/workbench-landing.ts'

it('已移植的项目、中心及任务恢复到岗位首页', () => {
  for (const view of ['project-operations', 'procurement-center', 'material-center', 'quality-center',
    'finance-center', 'human-center', 'tasks', 'doclib', 'calendar', 'weekly-daily-reports', 'work-methods'] as const) {
    expect(workbenchLanding(view)).toBe('dashboard')
  }
})

it('尚未迁移的功能保留当前页面', () => {
  for (const view of ['dashboard', 'profile', 'personal-pages', 'groups', 'organization', 'ai-assistant'] as const) {
    expect(workbenchLanding(view)).toBe(view)
  }
})
