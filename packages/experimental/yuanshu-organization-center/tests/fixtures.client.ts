/** 组织架构插件测试快照：仅用于单元与渲染测试，不代表真实业务数据。 */
import type { RawDepartment, RawOrganizationMember } from '../src/client/organization-model.ts'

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
      avatar: 'https://img.example.cn/zhouwei.png',
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-06-01T00:00:00Z',
    },
    { id: 53, username: 'gaojing', nickname: '高静', departmentId: 2, status: 0, roles: [] },
    { id: 54, username: 'liuyang', nickname: '刘洋', departmentId: 0, status: 1, roles: ['质量专员'] },
  ]
}
