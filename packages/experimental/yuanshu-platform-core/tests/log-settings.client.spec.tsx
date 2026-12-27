// @vitest-environment jsdom
/** 设置页日志信息验证：读取日志内容、切换文件与上传问题反馈。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LogSettings } from '../src/client/app/settings/LogSettings.tsx'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

const files = [
  { name: 'host-2026-12-27.jsonl', size: 24, updatedAt: '2026-12-27T00:00:00.000Z' },
  { name: 'host-2026-12-26.jsonl', size: 20, updatedAt: '2026-12-26T00:00:00.000Z' },
]

function stubLogFetch(overrides: { upload?: () => Response } = {}) {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
  const requests: { readonly url: string; readonly init: RequestInit | undefined }[] = []
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    requests.push({ url: input, init })
    if (input === '/yuanshu-workbench/logs/files') return Response.json({ directory: '/var/log/yuanshu', files })
    if (input.startsWith('/yuanshu-workbench/logs/file?')) {
      const name = new URL(input, 'http://localhost').searchParams.get('name')
      const info = files.find(file => file.name === name)
      if (info === undefined) return Response.json({ error: '日志文件不存在' }, { status: 404 })
      return Response.json({ ...info, content: name?.includes('27') ? '{"message":"今日日志"}\n' : '{"message":"昨日日志"}\n' })
    }
    if (input === '/yuanshu-feedback/upload') {
      if (overrides.upload !== undefined) return overrides.upload()
      const body = init?.body
      if (!(body instanceof FormData)) throw new Error('missing form data')
      const file = body.get('file')
      if (!(file instanceof File)) throw new Error('missing log file')
      expect(file.name).toBe('host-2026-12-27.jsonl')
      expect(await file.text()).toBe('{"message":"今日日志"}\n')
      return Response.json({ data: { file_id: 42, name: file.name, mime_type: 'text/plain', size: file.size, url: '/file/42' } })
    }
    if (input === '/yuanshu-feedback') {
      return Response.json({ data: { submitted: true } })
    }
    throw new Error(`unexpected request ${input}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  return requests
}

it('读取日志列表和内容，切换文件后把所选日志作为附件提交至问题反馈', async () => {
  const requests = stubLogFetch()
  render(<LogSettings />)
  await waitFor(() => { expect(screen.getByLabelText('日志文件内容').textContent).toContain('今日日志') })
  expect(screen.getByText('/var/log/yuanshu')).toBeDefined()

  fireEvent.change(screen.getByLabelText('日志文件'), { target: { value: 'host-2026-12-26.jsonl' } })
  await waitFor(() => { expect(screen.getByLabelText('日志文件内容').textContent).toContain('昨日日志') })
  fireEvent.change(screen.getByLabelText('日志文件'), { target: { value: 'host-2026-12-27.jsonl' } })
  await waitFor(() => { expect(screen.getByLabelText('日志文件内容').textContent).toContain('今日日志') })

  fireEvent.change(screen.getByLabelText('问题描述（可选）'), { target: { value: '页面日志异常' } })
  fireEvent.click(screen.getByRole('button', { name: '上传至问题反馈' }))
  await waitFor(() => { expect(screen.getByRole('status').textContent).toBe('日志文件已上传至问题反馈') })
  const submit = requests.find(request => request.url === '/yuanshu-feedback')
  expect(submit).toBeDefined()
  const body = submit?.init?.body
  if (typeof body !== 'string') throw new Error('missing feedback body')
  expect(JSON.parse(body)).toMatchObject({
    content: '页面日志异常',
    attachments: [{ file_id: 42, name: 'host-2026-12-27.jsonl', mime_type: 'text/plain', url: '/file/42' }],
    page_path: '/settings/logs',
    page_title: '日志信息',
  })
})

it('日志上传失败时保留日志内容与问题描述并显示错误', async () => {
  stubLogFetch({ upload: () => Response.json({ error: '反馈服务不可用' }, { status: 502 }) })
  render(<LogSettings />)
  await waitFor(() => { expect(screen.getByLabelText('日志文件内容').textContent).toContain('今日日志') })
  fireEvent.change(screen.getByLabelText('问题描述（可选）'), { target: { value: '需要保留的描述' } })
  fireEvent.click(screen.getByRole('button', { name: '上传至问题反馈' }))
  await waitFor(() => { expect(screen.getByRole('alert').textContent).toBe('反馈服务不可用') })
  expect(screen.getByLabelText('日志文件内容').textContent).toContain('今日日志')
  expect(screen.getByLabelText<HTMLTextAreaElement>('问题描述（可选）').value).toBe('需要保留的描述')
})

it('日志文件记录未启用时显示错误并保留刷新入口', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })))
  render(<LogSettings />)
  await waitFor(() => { expect(screen.getByRole('alert').textContent).toBe('当前未启用宿主日志文件记录') })
  expect(screen.getByRole('button', { name: '刷新' })).toBeDefined()
})
