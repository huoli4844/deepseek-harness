// @vitest-environment jsdom
/** 业务读取路径选择：人力单据走组织代理，其他资源仍走只读数据目录。 */
import { afterEach, expect, it, vi } from 'vitest'
import { recordRefreshedAccess } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import { BusinessReadError, queryBusinessResource } from '../src/client/shared/business-read.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

function prepareStorage() {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
}

it('人力单据按资源标识转发到组织代理并保留查询参数', async () => {
  prepareStorage()
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
    Response.json({ code: 200, data: { items: [], total: 0 } }))
  vi.stubGlobal('fetch', fetchMock)
  await queryBusinessResource('hr/{resource}', { resource: 'lifecycle', page: '1', page_size: '20' }, new AbortController().signal)
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/yuanshu-workbench/organization/hr-records/lifecycle?page=1&page_size=20')
})

it('人力资源标识非法时在本地拒绝，不发起请求', async () => {
  prepareStorage()
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  await expect(queryBusinessResource('hr/{resource}', { resource: '../users' }, new AbortController().signal))
    .rejects.toMatchObject({ status: 400 })
  expect(fetchMock).not.toHaveBeenCalled()
})

it('人力单据业务码失败时不返回数据', async () => {
  prepareStorage()
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 500, message: '查询服务异常', data: {} })))
  await expect(queryBusinessResource('hr/{resource}', { resource: 'lifecycle' }, new AbortController().signal))
    .rejects.toThrow('Invalid business response')
})

it('缺少登录身份时拒绝读取', async () => {
  await expect(queryBusinessResource('projects', {}, new AbortController().signal))
    .rejects.toBeInstanceOf(BusinessReadError)
})

it('请求期间静默刷新令牌后继续返回读取结果，人工切换身份时仍拒绝', async () => {
  localStorage.setItem('workbench-client-token', 'refresh-old')
  localStorage.setItem('yuanshu-active-tenant', '3')
  vi.stubGlobal('fetch', vi.fn(async () => {
    recordRefreshedAccess('refresh-old', 'refresh-new')
    localStorage.setItem('workbench-client-token', 'refresh-new')
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  }))
  await expect(queryBusinessResource('projects', {}, new AbortController().signal)).resolves.toEqual({ items: [], total: 0 })

  localStorage.setItem('workbench-client-token', 'account-before')
  vi.stubGlobal('fetch', vi.fn(async () => {
    localStorage.setItem('workbench-client-token', 'account-after')
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  }))
  await expect(queryBusinessResource('projects', {}, new AbortController().signal)).rejects.toMatchObject({ status: 409 })
})
