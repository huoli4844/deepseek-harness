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
        name: '项目工作台',
        rows: [
          { title: '今日待办', detail: '3' },
          { title: '风险事项', detail: '' },
        ],
      },
    },
    items: {
      state: 'ready',
      data: {
        name: '项目工作台',
        items: [
          { kind: 'risk', id: 7, title: '交付延期风险', code: 'R-001', project: 'EP220501', owner: '张工', deadline: '2026-12-22', status: 'open' },
          { kind: 'task', id: 8, title: '确认样件评审计划', project: 'EP220501', owner: '李工' },
        ],
      },
    },
    milestones: {
      state: 'ready',
      data: {
        name: '项目工作台',
        rows: [{ title: 'M1 样件验证', detail: '计划日期 2026-12-25 · 阶段评审' }],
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
    items: denied(),
    milestones: denied(),
    loadedAt: FIXED_LOADED_AT,
  }
}

/** 构造来源就绪但无记录的我的工作快照。 */
export function emptyMyWorkSnapshot(): MyWorkSnapshot {
  return {
    profile: { state: 'ready', data: { roles: [] } },
    briefing: { state: 'ready', data: { name: '', rows: [] } },
    items: { state: 'ready', data: { name: '', items: [] } },
    milestones: { state: 'ready', data: { name: '', rows: [] } },
    loadedAt: FIXED_LOADED_AT,
  }
}
