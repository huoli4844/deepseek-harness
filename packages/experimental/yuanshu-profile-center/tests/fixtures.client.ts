/** 个人中心插件测试快照：仅用于单元与渲染测试，不代表真实业务数据。 */
import type { ProfileSnapshot } from '../src/client/profile-model.ts'

/** 北京时间 2026-12-19 10:30:00 的 epoch 毫秒。 */
export const FIXED_LOADED_AT = Date.UTC(2026, 11, 19, 2, 30, 0)

/** 构造员工权限接口的测试快照。 */
function readyAccess(): ProfileSnapshot['access'] {
  return {
    state: 'ready',
    data: {
      userId: 52,
      tenantId: '100',
      roles: [{ id: 1, name: '项目经理', code: 'pm' }],
      permissions: ['project.read', 'procurement.read', 'project.read'],
    },
  }
}

/** 构造可读的个人中心测试快照。 */
export function readyProfileSnapshot(): ProfileSnapshot {
  return {
    me: {
      state: 'ready',
      data: {
        id: 52,
        username: 'zhouwei',
        nickname: '周伟',
        roles: [{ id: 1, name: '项目经理', code: 'pm' }],
        email: 'zhou@example.com',
        phone: '13800000000',
        createdAt: '2026-01-01T00:00:00Z',
      },
    },
    profile: {
      state: 'ready',
      data: {
        department: '项目管理部',
        position: '项目经理',
        employeeNo: 'SH-0052',
        supervisor: '陈经理',
        tenant: '少仕',
        workbenchName: '项目工作台',
        roleNames: ['项目经理'],
      },
    },
    positions: {
      state: 'ready',
      data: [
        { id: 27, name: '项目经理', description: '负责项目交付与风险跟踪' },
        { id: 28, name: '质量专员', description: '兼任质量巡检' },
      ],
    },
    assignments: {
      state: 'ready',
      data: [
        { id: 1, userId: 52, positionId: 27, status: 1, isPrimary: true, startDate: '2026-01-01' },
        { id: 2, userId: 52, positionId: 28, status: 1, isPrimary: false, startDate: '2026-06-01', endDate: '' },
        { id: 3, userId: 52, positionId: 27, status: 1, isPrimary: true, startDate: '2024-01-01', endDate: '2025-12-31' },
      ],
    },
    access: readyAccess(),
    loadedAt: FIXED_LOADED_AT,
  }
}

/** 构造全部来源受限的个人中心测试快照。 */
export function deniedProfileSnapshot(): ProfileSnapshot {
  const denied = () => ({ state: 'denied' as const })
  return {
    me: denied(),
    profile: denied(),
    positions: denied(),
    assignments: denied(),
    access: denied(),
    loadedAt: FIXED_LOADED_AT,
  }
}

/** 构造来源就绪但字段缺失的个人中心测试快照。 */
export function emptyProfileSnapshot(): ProfileSnapshot {
  return {
    me: { state: 'ready', data: { id: 52, roles: [] } },
    profile: { state: 'ready', data: { roleNames: [] } },
    positions: { state: 'ready', data: [] },
    assignments: { state: 'ready', data: [] },
    access: { state: 'ready', data: { userId: 52, roles: null, permissions: null } },
    loadedAt: FIXED_LOADED_AT,
  }
}
