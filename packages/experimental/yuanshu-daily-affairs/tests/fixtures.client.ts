/** 公共中心测试快照：仅用于单元与渲染测试，不代表真实业务数据。 */
import type { LoadResult } from '../src/client/model.ts'
import type { MyWorkSnapshot } from '../src/client/my-work-model.ts'

/** 北京时间 2026-12-19 10:30:00 的 epoch 毫秒。 */
export const FIXED_LOADED_AT = Date.UTC(2026, 11, 19, 2, 30, 0)

/** 构造可读的我的工作测试快照。 */
export function readyMyWorkSnapshot(): MyWorkSnapshot {
  return {
    profile: {
      state: 'ready',
      data: {
        workbenchName: '项目工作台',
        tenantName: '少仕',
        roles: [{
          name: '项目经理',
          code: 'project_manager',
          scopeType: 'department',
          department: '项目管理部',
          projectCount: 2,
          projectCodes: ['EP220501', 'EP220302'],
        }],
        capabilities: ['workbench', 'projects'],
      },
    },
    briefing: {
      state: 'ready',
      data: {
        greeting: '下午好，李经理',
        kpis: [{ label: '今日待办', value: '3' }, { label: '风险事项', value: '1' }],
        today: [{ title: '今日待办', detail: '3 项待处理' }],
        exceptions: [{ title: '交付延期', detail: '样机联调计划已延期' }],
      },
    },
    decisions: {
      state: 'ready',
      data: {
        items: [{
          id: 'AR-2026-0013',
          title: 'AR-2026-0013 待检待入库',
          domain: 'procurement',
          severity: 'high',
          deadline: '2026-12-24',
          recommendation: '核验到货数量并完成检验入库',
          evidence: '到货物料尚未完成检验与入库',
          workbench: 'procurement',
          recordCode: 'AR-2026-0013',
        }],
      },
    },
    home: {
      state: 'ready',
      data: {
        name: '项目工作台',
        items: [
          { kind: 'risk', id: 7, title: '交付延期风险', code: 'R-001', project: 'EP220501', owner: '张工', deadline: '2026-12-22', status: 'open' },
          { kind: 'task', id: 8, title: '确认样件评审计划', project: 'EP220501', owner: '李工' },
        ],
        milestones: [{ title: 'M1 样件验证', detail: 'EP220501 · 2026-12-25', date: '2026-12-25' }],
        metrics: { my_open_tasks: 2, my_overdue_tasks: 1, open_risks: 1, high_risks: 1 },
        dataScope: 'department',
      },
    },
    projectTotal: { state: 'ready', data: 20 },
    dailyReport: {
      state: 'ready',
      data: {
        today: '2026-12-30',
        days: [{ date: '2026-12-29', status: 'submitted' }],
        report: {
          workDate: '2026-12-29',
          status: 'submitted',
          completedWork: '完成我的工作日报接入',
          inProgressWork: '开发周报摘要',
          plannedWork: '联调工作台投影接口',
          issuesAndRisks: '',
          needSupport: '',
          submittedAt: '2026-12-29T10:30:00+08:00',
        },
      },
    },
    weeklyReport: {
      state: 'ready',
      data: {
        currentWeekStart: '2026-12-28',
        weeks: [
          { weekStart: '2026-12-28', report: null },
          {
            weekStart: '2026-12-21',
            report: {
              periodStart: '2026-12-21',
              periodEnd: '2026-12-27',
              status: 'submitted',
              progressSummary: '完成工作台改造',
              completedWork: '接入日报与周报',
              plannedWork: '验证接口',
              issuesAndRisks: '',
              needSupport: '',
              submittedAt: '2026-12-24T15:56:07+08:00',
            },
          },
        ],
      },
    },
    loadedAt: FIXED_LOADED_AT,
  }
}

/** 构造全部来源权限受限的我的工作快照。 */
export function deniedMyWorkSnapshot(): MyWorkSnapshot {
  const denied = <T>(): LoadResult<T> => ({ state: 'denied' })
  return {
    profile: denied(),
    briefing: denied(),
    decisions: denied(),
    home: denied(),
    projectTotal: denied(),
    dailyReport: denied(),
    weeklyReport: denied(),
    loadedAt: FIXED_LOADED_AT,
  }
}

/** 构造来源就绪但无记录的我的工作快照。 */
export function emptyMyWorkSnapshot(): MyWorkSnapshot {
  return {
    profile: { state: 'ready', data: { roles: [] } },
    briefing: { state: 'ready', data: { kpis: [], today: [], exceptions: [] } },
    decisions: { state: 'ready', data: { items: [] } },
    home: { state: 'ready', data: { name: '', items: [], milestones: [], metrics: {} } },
    projectTotal: { state: 'ready', data: 0 },
    dailyReport: { state: 'ready', data: { today: '2026-12-30', days: [], report: null } },
    weeklyReport: {
      state: 'ready',
      data: {
        currentWeekStart: '2026-12-28',
        weeks: [
          { weekStart: '2026-12-28', report: null },
          { weekStart: '2026-12-21', report: null },
        ],
      },
    },
    loadedAt: FIXED_LOADED_AT,
  }
}
