/** 校验组织架构代理的路径映射与方法约束，不依赖实际后台。 */
import { expect, it } from 'vitest'
import { organizationProxyRoute } from '../src/organization-proxy.ts'

it('组织查询走固定路由，成员写按 ID 与后缀转发', () => {
  expect(organizationProxyRoute('/yuanshu-workbench/organization/departments/tree', 'GET')).toEqual({
    type: 'read', remote: '/api/v1/departments/tree',
  })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/roles', 'GET')).toEqual({
    type: 'read', remote: '/api/v1/roles',
  })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users', 'GET')).toEqual({
    type: 'read', remote: '/api/v1/users',
  })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/63', 'PUT')).toEqual({
    type: 'write', remote: '/api/v1/users/63',
  })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/63', 'DELETE')).toEqual({
    type: 'write', remote: '/api/v1/users/63',
  })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/63/status', 'PUT')).toEqual({
    type: 'write', remote: '/api/v1/users/63/status',
  })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/63/roles', 'POST')).toEqual({
    type: 'write', remote: '/api/v1/users/63/roles',
  })
})

it('查询路由仅允许 GET，成员写路由按后缀限定方法', () => {
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users', 'PUT')).toEqual({ type: 'method', allow: 'GET' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/63', 'GET')).toEqual({
    type: 'method', allow: 'PUT, POST, DELETE',
  })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/63/status', 'POST')).toEqual({
    type: 'method', allow: 'PUT, POST, DELETE',
  })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/63/roles', 'PUT')).toEqual({
    type: 'method', allow: 'PUT, POST, DELETE',
  })
})

it('未知路径与带尾部斜杠的伪 ID 路径不映射', () => {
  expect(organizationProxyRoute('/yuanshu-workbench/organization/unknown', 'GET')).toBeUndefined()
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/63/', 'PUT')).toBeUndefined()
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/abc', 'PUT')).toBeUndefined()
  expect(organizationProxyRoute('/yuanshu-workbench/organization/users/63/unknown', 'PUT')).toBeUndefined()
})

it('人力概览与单据代理仅放行指定 GET 路由', () => {
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-overview/lifecycle', 'GET'))
    .toEqual({ type: 'read', remote: '/api/v1/apps/shaoshi/hr/lifecycle/overview' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-overview/lifecycle', 'POST'))
    .toEqual({ type: 'method', allow: 'GET' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-overview/contracts', 'GET')).toBeUndefined()
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/payroll-runs', 'GET'))
    .toEqual({ type: 'read', remote: '/api/v1/apps/shaoshi/hr/payroll-runs' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-schema', 'GET'))
    .toEqual({ type: 'read', remote: '/api/v1/apps/shaoshi/hr/schema' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-schema', 'POST'))
    .toEqual({ type: 'method', allow: 'GET' })
})

it('人力单据资源支持查询、新增、更新、删除与引用选项，不允许非法路径', () => {
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/lifecycle', 'GET'))
    .toEqual({ type: 'read', remote: '/api/v1/apps/shaoshi/hr/lifecycle' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/probation-reviews', 'GET'))
    .toEqual({ type: 'read', remote: '/api/v1/apps/shaoshi/hr/probation-reviews' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts', 'POST'))
    .toEqual({ type: 'write', remote: '/api/v1/apps/shaoshi/hr/contracts' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/42', 'PUT'))
    .toEqual({ type: 'write', remote: '/api/v1/apps/shaoshi/hr/contracts/42' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/42', 'DELETE'))
    .toEqual({ type: 'write', remote: '/api/v1/apps/shaoshi/hr/contracts/42' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/options/employee_id', 'GET'))
    .toEqual({ type: 'read', remote: '/api/v1/apps/shaoshi/hr/contracts/options/employee_id' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/lifecycle', 'PATCH'))
    .toEqual({ type: 'method', allow: 'GET, POST' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/42', 'GET'))
    .toEqual({ type: 'method', allow: 'PUT, DELETE' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/options/employee_id', 'POST'))
    .toEqual({ type: 'method', allow: 'GET' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/../users', 'GET')).toBeUndefined()
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/Bad_Name', 'GET')).toBeUndefined()
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/0', 'PUT')).toBeUndefined()
})
