// @vitest-environment jsdom
/** 验证业务请求遇到租约过期 403 时主动续租并重试，不依赖定时续租。 */
import { afterEach, expect, it, vi } from 'vitest'
import { pendingProjectReport } from '../src/client/modules/business-forms/source.ts'
import { pendingImport } from '../src/client/modules/batch-import/source.ts'
import { pendingDocument } from '../src/client/modules/project-document/source.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

function login(): void {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
}

function json(data: unknown, status = 200): Response {
  return Response.json({ data }, { status })
}

it('表单请求收到租约 403 时续租并重试一次', async () => {
  login()
  let dataCalls = 0
  let bindCalls = 0
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/assistant-session/bind?')) {
      bindCalls += 1
      return json({ bound: true, account: '3:7' })
    }
    if (url.includes('/project-report-form?')) {
      dataCalls += 1
      return dataCalls === 1 ? json({}, 403) : json({ draft: null })
    }
    throw new Error('unexpected request')
  }))
  await expect(pendingProjectReport('s1', new AbortController().signal)).resolves.toBeUndefined()
  expect([dataCalls, bindCalls]).toEqual([2, 1])
})

it('批量导入请求收到租约 403 时续租并重试一次', async () => {
  login()
  let dataCalls = 0
  let bindCalls = 0
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/assistant-session/bind?')) {
      bindCalls += 1
      return json({ bound: true, account: '3:7' })
    }
    if (url.includes('/batch-import/pending?')) {
      dataCalls += 1
      return dataCalls === 1 ? json({}, 403) : json({ view: null })
    }
    throw new Error('unexpected request')
  }))
  await expect(pendingImport('s1', new AbortController().signal)).resolves.toBeNull()
  expect([dataCalls, bindCalls]).toEqual([2, 1])
})

it('项目文件请求收到租约 403 时续租并重试一次', async () => {
  login()
  let dataCalls = 0
  let bindCalls = 0
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/assistant-session/bind?')) {
      bindCalls += 1
      return json({ bound: true, account: '3:7' })
    }
    if (url.includes('/project-document/pending?')) {
      dataCalls += 1
      return dataCalls === 1 ? json({}, 403) : json({ selection: null, job: null })
    }
    throw new Error('unexpected request')
  }))
  await expect(pendingDocument('s1', new AbortController().signal)).resolves.toEqual({ selection: null, job: null })
  expect([dataCalls, bindCalls]).toEqual([2, 1])
})
