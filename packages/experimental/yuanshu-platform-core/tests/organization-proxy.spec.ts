/** 校验组织架构代理的路径映射与方法约束，不依赖实际后台。 */
import { expect, it, vi } from 'vitest'
import { proxyIdentityRequest } from '../src/identity-proxy.ts'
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
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/overview', 'GET'))
    .toEqual({ type: 'read', remote: '/api/v1/apps/shaoshi/hr/contracts/overview' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/overview', 'POST'))
    .toEqual({ type: 'method', allow: 'GET' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/history/42', 'GET'))
    .toEqual({ type: 'read', remote: '/api/v1/apps/shaoshi/hr/contracts/history/42' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/history/42', 'DELETE'))
    .toEqual({ type: 'method', allow: 'GET' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/history/0', 'GET')).toBeUndefined()
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/reference-audit', 'GET'))
    .toEqual({ type: 'read', remote: '/api/v1/apps/shaoshi/hr/reference-audit' })
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/../users', 'GET')).toBeUndefined()
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/Bad_Name', 'GET')).toBeUndefined()
  expect(organizationProxyRoute('/yuanshu-workbench/organization/hr-records/contracts/0', 'PUT')).toBeUndefined()
})

it('身份代理把职级目录路由转发到平台接口并保留租户头', async () => {
  const request = vi.fn<typeof fetch>(async () => Response.json({ data: [] }))
  vi.stubGlobal('fetch', request)
  try {
    const response = {
      writeHead: vi.fn(),
      end: vi.fn(),
    }
    await proxyIdentityRequest({ url: '/yuanshu-workbench/identity/job-grades', method: 'GET' },
      response, 'https://auth.test', 'https://data.test', 'Bearer token', '3', new AbortController().signal)
    const call = request.mock.calls[0]
    const target = call?.[0]
    const url = typeof target === 'string' ? target : target instanceof URL ? target.href : target?.url
    expect(url).toBe('https://auth.test/api/v1/job-grades/all')
    expect(call?.[1]).toMatchObject({ headers: { authorization: 'Bearer token', 'X-Active-Tenant': '3' } })
    expect(response.writeHead).toHaveBeenCalledWith(200, expect.objectContaining({ 'content-type': 'application/json; charset=utf-8' }))
  } finally {
    vi.unstubAllGlobals()
  }
})

it('身份代理将标准岗位新增与更新转发到平台写接口并透传请求体', async () => {
  const request = vi.fn<typeof fetch>(async () => Response.json({ code: 200, message: 'success', data: {} }))
  vi.stubGlobal('fetch', request)
  try {
    const body = new TextEncoder().encode('{"name":"研发工程师","code":"P-RD"}')
    const created = { writeHead: vi.fn(), end: vi.fn() }
    await proxyIdentityRequest({ url: '/yuanshu-workbench/identity/positions', method: 'POST' },
      created, 'https://auth.test', 'https://data.test', 'Bearer token', '3',
      new AbortController().signal, body)
    const createCall = request.mock.calls[0]
    const createTarget = createCall?.[0]
    const createUrl = typeof createTarget === 'string' ? createTarget
      : createTarget instanceof URL ? createTarget.href : createTarget?.url
    expect(createUrl).toBe('https://auth.test/api/v1/positions')
    expect(createCall?.[1]).toMatchObject({
      method: 'POST',
      headers: { authorization: 'Bearer token', 'X-Active-Tenant': '3', 'content-type': 'application/json' },
    })
    expect(createCall?.[1]?.body).toEqual(body)

    const updated = { writeHead: vi.fn(), end: vi.fn() }
    await proxyIdentityRequest({ url: '/yuanshu-workbench/identity/positions/12', method: 'PUT' },
      updated, 'https://auth.test', 'https://data.test', 'Bearer token', '3',
      new AbortController().signal, body)
    const updateCall = request.mock.calls[1]
    const updateTarget = updateCall?.[0]
    const updateUrl = typeof updateTarget === 'string' ? updateTarget
      : updateTarget instanceof URL ? updateTarget.href : updateTarget?.url
    expect(updateUrl).toBe('https://auth.test/api/v1/positions/12')
    expect(updateCall?.[1]).toMatchObject({ method: 'PUT' })
  } finally {
    vi.unstubAllGlobals()
  }
})

it('身份代理只放行标准岗位约定方法并拒绝非法岗位标识', async () => {
  const request = vi.fn<typeof fetch>(async () => Response.json({ data: [] }))
  vi.stubGlobal('fetch', request)
  try {
    const deleteResponse = { writeHead: vi.fn(), end: vi.fn() }
    await proxyIdentityRequest({ url: '/yuanshu-workbench/identity/positions', method: 'DELETE' },
      deleteResponse, 'https://auth.test', 'https://data.test', 'Bearer token', '3', new AbortController().signal)
    expect(deleteResponse.writeHead).toHaveBeenCalledWith(405, expect.objectContaining({ allow: 'GET, POST' }))
    const invalidId = { writeHead: vi.fn(), end: vi.fn() }
    await proxyIdentityRequest({ url: '/yuanshu-workbench/identity/positions/abc', method: 'PUT' },
      invalidId, 'https://auth.test', 'https://data.test', 'Bearer token', '3', new AbortController().signal)
    expect(invalidId.writeHead).toHaveBeenCalledWith(404, expect.anything())
    const readOnlyGrade = { writeHead: vi.fn(), end: vi.fn() }
    await proxyIdentityRequest({ url: '/yuanshu-workbench/identity/job-grades', method: 'POST' },
      readOnlyGrade, 'https://auth.test', 'https://data.test', 'Bearer token', '3', new AbortController().signal)
    expect(readOnlyGrade.writeHead).toHaveBeenCalledWith(405, expect.objectContaining({ allow: 'GET' }))
    expect(request).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})
