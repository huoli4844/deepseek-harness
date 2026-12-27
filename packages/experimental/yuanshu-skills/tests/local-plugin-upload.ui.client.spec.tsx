// @vitest-environment jsdom
/** 本机已安装插件上传弹窗的预填、提交与成功失败反馈。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { LocalPluginUploadDialog } from '../src/client/LocalPluginUploadDialog.tsx'
import type { LocalPluginUploadDialogProps } from '../src/client/LocalPluginUploadDialog.tsx'
import { zh } from '../src/client/locales.ts'
import type { MarketCard } from '../src/client/skills-store.ts'

const card: MarketCard = {
  kind: 'plugin', id: '@deepseek-ai/dsh-local-report', name: 'dsh-local-report', version: '1.2.0',
  status: '', description: '本地报表插件', updatedAt: '', tags: [], installed: true, local: true,
  enabled: true, localVersion: '1.2.0', remoteVersion: '', raw: null,
}

const t: LocalPluginUploadDialogProps['t'] = key => zh[key as keyof typeof zh] ?? key

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

function prepareLogin(): void {
  localStorage.setItem('workbench-client-token', 'employee-token')
  localStorage.setItem('yuanshu-active-tenant', '18')
}

it('预填本机插件字段，提交成功后显示提交成功', async () => {
  prepareLogin()
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) {
      return Response.json({ code: 200, data: { list: [{ id: 18, name: '航宇智造', code: 'hangyu' }], total: 1 } })
    }
    if (url.endsWith('/local-package')) {
      return new Response('zip-bytes', {
        status: 200,
        headers: { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="dsh-local-report-1.2.0.zip"' },
      })
    }
    if (url.endsWith('/versions')) return Response.json({ code: 200, data: { id: 31 } })
    return Response.json({ code: 200, data: { id: 21 } })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={card} t={t} onClose={vi.fn()} />)
  const keyInput = screen.getByRole<HTMLInputElement>('textbox', { name: '插件标识' })
  expect(keyInput.value).toBe('dsh-local-report')
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: '插件名称' }).value).toBe('dsh-local-report')
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: '插件说明' }).value).toBe('本地报表插件')
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: '插件版本（例如 1.2.0）' }).value).toBe('1.2.0')
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '发布范围' }).value).toBe('tenant')
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect(await screen.findByText('提交成功')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(5)
  const [packageUrl, packageInit] = fetchMock.mock.calls[1]!
  expect(packageUrl).toBe('/yuanshu-skills/workbench-plugins/local-package')
  expect(JSON.parse(packageInit?.body as string)).toEqual({ name: '@deepseek-ai/dsh-local-report' })
  const [rolesUrl, rolesInit] = fetchMock.mock.calls[3]!
  expect(rolesUrl).toBe('/yuanshu-skills/workbench-plugins/21/roles')
  expect(rolesInit?.method).toBe('PUT')
  expect(JSON.parse(rolesInit?.body as string)).toEqual({ tenant_id: 18, access_mode: 'none', role_ids: [] })
})

it('指定租户时从租户列表选择所属租户并提交所选租户', async () => {
  prepareLogin()
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) {
      return Response.json({ code: 200, data: { list: [
        { id: 3, name: '少仕科技', code: 'shaoshi' },
        { id: 18, name: '航宇智造', code: 'hangyu' },
      ], total: 2 } })
    }
    if (url.endsWith('/local-package')) {
      return new Response('zip-bytes', {
        status: 200,
        headers: { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="dsh-local-report-1.2.0.zip"' },
      })
    }
    if (url.endsWith('/versions')) return Response.json({ code: 200, data: { id: 31 } })
    return Response.json({ code: 200, data: { id: 21 } })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={card} t={t} onClose={vi.fn()} />)
  fireEvent.change(screen.getByRole('combobox', { name: '发布范围' }), { target: { value: 'tenant' } })
  const select = await screen.findByRole<HTMLSelectElement>('combobox', { name: '所属租户' })
  await screen.findByRole('option', { name: '少仕科技（shaoshi）' })
  expect(select.value).toBe('18')
  fireEvent.change(select, { target: { value: '3' } })
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect(await screen.findByText('提交成功')).toBeTruthy()
  const createCall = fetchMock.mock.calls.find((call) => {
    const url = typeof call[0] === 'string' ? call[0] : call[0] instanceof URL ? call[0].href : call[0].url
    return url === '/yuanshu-skills/workbench-plugins'
  })
  expect(JSON.parse(createCall?.[1]?.body as string)).toMatchObject({ scope: 'tenant', owner_tenant_id: 3 })
})

it('选择指定角色时加载角色列表并随插件授权提交', async () => {
  prepareLogin()
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) {
      return Response.json({ code: 200, data: { list: [
        { id: 3, name: '少仕科技', code: 'shaoshi' },
        { id: 18, name: '航宇智造', code: 'hangyu' },
      ], total: 2 } })
    }
    if (url.startsWith('/yuanshu-skills/roles/all')) {
      return Response.json({ code: 200, data: [
        { id: 51, name: '管理员', code: 'admin', status: 1 },
        { id: 52, name: '财务', code: 'finance', status: 1 },
      ] })
    }
    if (url.endsWith('/local-package')) {
      return new Response('zip-bytes', {
        status: 200,
        headers: { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="dsh-local-report-1.2.0.zip"' },
      })
    }
    if (url.endsWith('/versions')) return Response.json({ code: 200, data: { id: 31 } })
    return Response.json({ code: 200, data: { id: 21 } })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={card} t={t} onClose={vi.fn()} />)
  fireEvent.change(screen.getByRole('combobox', { name: '发布范围' }), { target: { value: 'tenant' } })
  const tenantSelect = await screen.findByRole<HTMLSelectElement>('combobox', { name: '所属租户' })
  await screen.findByRole('option', { name: '少仕科技（shaoshi）' })
  fireEvent.change(tenantSelect, { target: { value: '3' } })
  fireEvent.change(screen.getByRole('combobox', { name: '访问模式' }), { target: { value: 'roles' } })
  const adminRole = await screen.findByRole('checkbox', { name: '管理员（admin）' })
  const financeRole = await screen.findByRole('checkbox', { name: '财务（finance）' })
  fireEvent.click(adminRole)
  fireEvent.click(financeRole)
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect(await screen.findByText('提交成功')).toBeTruthy()
  const rolesCall = fetchMock.mock.calls.find((call) => {
    const url = typeof call[0] === 'string' ? call[0] : call[0] instanceof URL ? call[0].href : call[0].url
    return url === '/yuanshu-skills/workbench-plugins/21/roles'
  })
  expect(rolesCall?.[1]?.method).toBe('PUT')
  expect(new Headers(rolesCall?.[1]?.headers).get('x-active-tenant')).toBe('3')
  expect(JSON.parse(rolesCall?.[1]?.body as string)).toEqual({ tenant_id: 3, access_mode: 'roles', role_ids: [51, 52] })
})

it('访问模式选择指定角色但未选择角色时阻止提交', async () => {
  prepareLogin()
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/roles/all')) {
      return Response.json({ code: 200, data: [{ id: 51, name: '管理员', code: 'admin', status: 1 }] })
    }
    return Response.json({ code: 200, data: {} })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={card} t={t} onClose={vi.fn()} />)
  fireEvent.change(screen.getByRole('combobox', { name: '访问模式' }), { target: { value: 'roles' } })
  await screen.findByRole('checkbox', { name: '管理员（admin）' })
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect((await screen.findByRole('alert')).textContent).toContain('角色')
  expect(fetchMock.mock.calls.some((call) => {
    const url = typeof call[0] === 'string' ? call[0] : call[0] instanceof URL ? call[0].href : call[0].url
    return url.endsWith('/local-package')
  })).toBe(false)
})

it('租户列表加载失败时显示错误并可重试', async () => {
  prepareLogin()
  let attempts = 0
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) {
      attempts += 1
      if (attempts === 1) return Response.json({ code: 500 }, { status: 500 })
      return Response.json({ code: 200, data: { list: [{ id: 18, name: '航宇智造', code: 'hangyu' }], total: 1 } })
    }
    return Response.json({ code: 200, data: {} })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={card} t={t} onClose={vi.fn()} />)
  fireEvent.change(screen.getByRole('combobox', { name: '发布范围' }), { target: { value: 'tenant' } })
  expect((await screen.findByRole('alert')).textContent).toContain('租户列表加载失败')
  fireEvent.click(screen.getByRole('button', { name: '重试' }))
  expect(await screen.findByRole('option', { name: '航宇智造（hangyu）' })).toBeTruthy()
})

it('打包或上传失败时展示失败信息且保留表单', async () => {
  prepareLogin()
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) {
      return Response.json({ code: 200, data: { list: [{ id: 18, name: '航宇智造', code: 'hangyu' }], total: 1 } })
    }
    return Response.json({ error: '本机没有找到该插件包' }, { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={card} t={t} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect((await screen.findByRole('alert')).textContent).toContain('本机没有找到该插件包')
  expect(screen.queryByText('提交成功')).toBeNull()
  expect(screen.getByRole('button', { name: '提交' })).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it('后台已有同名插件时提交打包后的新版本到现有插件', async () => {
  prepareLogin()
  const remoteCard: MarketCard = { ...card, remotePluginId: '21', remoteVersion: '1.3.0', remoteVersionId: '31' }
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) {
      return Response.json({ code: 200, data: { list: [{ id: 18, name: '航宇智造', code: 'hangyu' }], total: 1 } })
    }
    if (url.endsWith('/local-package')) {
      return new Response('zip-bytes', {
        status: 200,
        headers: { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="dsh-local-report-1.2.0.zip"' },
      })
    }
    if (url === '/yuanshu-skills/workbench-plugins/21/versions') return Response.json({ code: 200, data: { id: 32 } })
    return Response.json({ code: 200, data: {} })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={remoteCard} t={t} onClose={vi.fn()} />)
  expect(screen.getByText('检测到后台已有对应插件，提交后将向该插件上传本地新版本。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect(await screen.findByText('提交成功')).toBeTruthy()
  const versionCall = fetchMock.mock.calls.find(call => call[0] === '/yuanshu-skills/workbench-plugins/21/versions')
  expect(versionCall?.[1]?.method).toBe('POST')
  expect(fetchMock.mock.calls.some(call => call[0] === '/yuanshu-skills/workbench-plugins' && call[1]?.method === 'POST')).toBe(false)
})

it('必填字段不合法时在弹窗内提示且不发起提交请求', async () => {
  prepareLogin()
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    Response.json({ code: 200, data: { list: [{ id: 18, name: '航宇智造', code: 'hangyu' }], total: 1 } }))
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={card} t={t} onClose={vi.fn()} />)
  fireEvent.change(screen.getByRole('textbox', { name: '插件版本（例如 1.2.0）' }), { target: { value: '1.2' } })
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect((await screen.findByRole('alert')).textContent).toContain('严格语义版本号')
  expect(fetchMock.mock.calls.some((call) => {
    const url = typeof call[0] === 'string' ? call[0] : call[0] instanceof URL ? call[0].href : call[0].url
    return url.endsWith('/local-package') || url === '/yuanshu-skills/workbench-plugins'
  })).toBe(false)
})
