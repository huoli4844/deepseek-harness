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
  enabled: true, raw: null,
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
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect(await screen.findByText('提交成功')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(3)
  const [packageUrl, packageInit] = fetchMock.mock.calls[0]!
  expect(packageUrl).toBe('/yuanshu-skills/workbench-plugins/local-package')
  expect(JSON.parse(packageInit?.body as string)).toEqual({ name: '@deepseek-ai/dsh-local-report' })
})

it('打包或上传失败时展示失败信息且保留表单', async () => {
  prepareLogin()
  const fetchMock = vi.fn(async () => Response.json({ error: '本机没有找到该插件包' }, { status: 404 }))
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={card} t={t} onClose={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect((await screen.findByRole('alert')).textContent).toContain('本机没有找到该插件包')
  expect(screen.queryByText('提交成功')).toBeNull()
  expect(screen.getByRole('button', { name: '提交' })).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('必填字段不合法时在弹窗内提示且不请求接口', async () => {
  prepareLogin()
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  render(<LocalPluginUploadDialog card={card} t={t} onClose={vi.fn()} />)
  fireEvent.change(screen.getByRole('textbox', { name: '插件版本（例如 1.2.0）' }), { target: { value: '1.2' } })
  fireEvent.click(screen.getByRole('button', { name: '提交' }))
  expect((await screen.findByRole('alert')).textContent).toContain('严格语义版本号')
  expect(fetchMock).not.toHaveBeenCalled()
})
