/** 公共中心测试快照：仅用于单元与渲染测试，不代表真实业务数据。 */
import type { LoadResult } from '../src/client/model.ts'
import type { MyWorkSnapshot } from '../src/client/my-work-model.ts'
import type { RawDepartment, RawOrganizationMember } from '../src/client/organization-model.ts'
import type { ProfileSnapshot } from '../src/client/profile-model.ts'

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

/** 构造两级部门树测试数据。 */
export function readyDepartments(): readonly RawDepartment[] {
  return [{
    id: 1,
    name: '少仕制造有限公司',
    parentId: 0,
    leader: '张总',
    children: [{
      id: 2,
      name: '项目管理部',
      parentId: 1,
      leader: '陈经理',
      children: [],
    }],
  }]
}

/** 构造完整组织成员目录测试数据，包含直属部门成员与未匹配到部门成员。 */
export function readyDirectory(): readonly RawOrganizationMember[] {
  return [
    {
      id: 52, username: 'zhouwei', nickname: '周伟', departmentId: 2, status: 1, roles: ['项目经理'],
      email: 'zhou@example.com', phone: '13800000000', tenantUsername: 'sh_zhouwei',
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-06-01T00:00:00Z',
    },
    { id: 53, username: 'gaojing', nickname: '高静', departmentId: 2, status: 0, roles: [] },
    { id: 54, username: 'liuyang', nickname: '刘洋', departmentId: 0, status: 1, roles: ['质量专员'] },
  ]
}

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
  const denied = <T>(): LoadResult<T> => ({ state: 'denied' })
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
