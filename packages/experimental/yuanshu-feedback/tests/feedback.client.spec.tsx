// @vitest-environment jsdom
/** 验证反馈页面的提交顺序和失败保留输入；不连接真实后台。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { FeedbackContainer } from '../src/client/FeedbackContainer.tsx'
import { FloatingFeedback } from '../src/client/FloatingFeedback.tsx'
import { feedbackZh as zh } from '../src/client/feedback-locales.ts'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

const t = (key: keyof typeof zh): string => zh[key]

it('先上传截图，再以附件标识提交反馈，并由宿主固定工作台类型', async () => {
  const requests: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    requests.push(input)
    if (input.endsWith('/upload')) {
      expect(init?.body).toBeInstanceOf(FormData)
      return Response.json({ data: { file_id: 42, name: 'screen.png', mime_type: 'image/png', size: 3, url: '/file/42' } })
    }
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual({ content: '页面异常',
      page_path: '/yuanshu-workbench/tasks', page_title: '我的任务', attachments: [
        { file_id: 42, name: 'screen.png', mime_type: 'image/png', size: 3, url: '/file/42' },
      ] })
    return Response.json({ data: { submitted: true } })
  }))
  render(<FeedbackContainer t={t} pageTitle="我的任务" pagePath="/yuanshu-workbench/tasks" />)
  expect(screen.getByText(/我的任务/u)).toBeDefined()
  fireEvent.change(screen.getByLabelText('问题描述'), { target: { value: '页面异常' } })
  fireEvent.change(screen.getByLabelText('截图、视频或日志'), { target: { files: [new File(['abc'], 'screen.png', { type: 'image/png' })] } })
  fireEvent.click(screen.getByRole('button', { name: '提交反馈' }))
  await waitFor(() => { expect(screen.getByRole('status').textContent).toBe('反馈已提交') })
  expect(requests).toEqual(['/yuanshu-feedback/upload', '/yuanshu-feedback'])
  expect(screen.getByLabelText<HTMLTextAreaElement>('问题描述').value).toBe('')
})

it('提交失败后保留描述和附件', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: '失败' }), { status: 502 })))
  render(<FeedbackContainer t={t} pageTitle="我的任务" pagePath="/yuanshu-workbench/tasks" />)
  fireEvent.change(screen.getByLabelText('问题描述'), { target: { value: '遇到问题' } })
  fireEvent.change(screen.getByLabelText('截图、视频或日志'), { target: { files: [new File(['abc'], 'screen.png', { type: 'image/png' })] } })
  fireEvent.click(screen.getByRole('button', { name: '提交反馈' }))
  await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('提交失败') })
  expect(screen.getByLabelText<HTMLTextAreaElement>('问题描述').value).toBe('遇到问题')
  expect(screen.getByText('screen.png')).toBeDefined()
})

it('悬浮入口打开反馈面板，并把粘贴的图片加入附件', () => {
  render(<FloatingFeedback t={t} pageTitle="经营总览" pagePath="/yuanshu-workbench/dashboard" />)
  const trigger = screen.getByRole('button', { name: '问题反馈' })
  fireEvent.click(trigger)
  expect(screen.getByRole('dialog', { name: '问题反馈' })).toBeDefined()
  expect(screen.getByText(/经营总览/u)).toBeDefined()
  const file = new File(['image'], 'clipboard.png', { type: 'image/png' })
  fireEvent.paste(screen.getByLabelText('问题描述'), { clipboardData: {
    items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }],
  } })
  expect(screen.getByText('clipboard.png')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '关闭反馈' }))
  expect(screen.queryByRole('dialog', { name: '问题反馈' })).toBeNull()
})

it('图片附件显示缩略图，点击后放大预览并可关闭', async () => {
  const revoke = vi.fn()
  vi.stubGlobal('URL', class PreviewURL extends URL {
    static override createObjectURL = vi.fn(() => 'blob:feedback-image')
    static override revokeObjectURL = revoke
  })
  render(<FeedbackContainer t={t} pageTitle="我的任务" pagePath="/yuanshu-workbench/tasks" />)
  fireEvent.change(screen.getByLabelText('截图、视频或日志'), {
    target: { files: [new File(['image'], 'screen.png', { type: 'image/png' })] },
  })
  const thumbnail = await screen.findByRole('button', { name: 'screen.png' })
  expect(thumbnail.querySelector('img')).toBeDefined()
  fireEvent.click(thumbnail)
  const preview = screen.getByRole('dialog', { name: '图片预览' })
  expect(preview.querySelector('img')?.getAttribute('src')).toBe('blob:feedback-image')
  fireEvent.click(screen.getByRole('button', { name: '关闭图片预览' }))
  expect(screen.queryByRole('dialog', { name: '图片预览' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '移除' }))
  expect(revoke).toHaveBeenCalledWith('blob:feedback-image')
})

it('拖动悬浮按钮后更新位置且不会误打开面板', () => {
  render(<FloatingFeedback t={t} pageTitle="我的任务" pagePath="/yuanshu-workbench/tasks" />)
  const trigger = screen.getByRole('button', { name: '问题反馈' })
  const surface = trigger.parentElement
  if (!surface) throw new Error('missing floating surface')
  Object.defineProperty(trigger, 'setPointerCapture', { value: vi.fn() })
  vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, toJSON: () => ({}),
  })
  vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
    x: 700, y: 530, left: 700, top: 530, right: 790, bottom: 570, width: 90, height: 40, toJSON: () => ({}),
  })
  fireEvent.pointerDown(trigger, { button: 0, pointerId: 1, clientX: 750, clientY: 550 })
  fireEvent.pointerMove(trigger, { pointerId: 1, clientX: 650, clientY: 450 })
  fireEvent.pointerUp(trigger, { pointerId: 1 })
  fireEvent.click(trigger)
  expect(trigger.style.left).toBe('600px')
  expect(trigger.style.top).toBe('430px')
  expect(screen.queryByRole('dialog', { name: '问题反馈' })).toBeNull()
})

it('全局面板切换时保留反馈打开时的位置与输入', () => {
  const view = render(<FloatingFeedback t={t} pageTitle="项目管理" pagePath="/panels/project" />)
  fireEvent.click(screen.getByRole('button', { name: '问题反馈' }))
  fireEvent.change(screen.getByLabelText('问题描述'), { target: { value: '项目卡片异常' } })
  view.rerender(<FloatingFeedback t={t} pageTitle="财务中心" pagePath="/panels/finance" />)
  expect(screen.getByText('项目管理')).toBeTruthy()
  expect(screen.getByLabelText<HTMLTextAreaElement>('问题描述').value).toBe('项目卡片异常')
})

it('成功 HTTP 但缺少确认回执时不清空反馈', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: {} })))
  render(<FeedbackContainer t={t} pageTitle="对话" pagePath="/conversation" />)
  fireEvent.change(screen.getByLabelText('问题描述'), { target: { value: '需要保留的反馈' } })
  fireEvent.click(screen.getByRole('button', { name: '提交反馈' }))
  await waitFor(() => { expect(screen.getByRole('status').textContent).toContain('提交回执无效') })
  expect(screen.getByLabelText<HTMLTextAreaElement>('问题描述').value).toBe('需要保留的反馈')
})
