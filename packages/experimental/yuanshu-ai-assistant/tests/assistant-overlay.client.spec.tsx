// @vitest-environment jsdom
/** 独立问答用户路径：按需启动、页面切换、错误重试、几何持久化与插件清理。 */
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { SlotTestRuntime } from '@deepseek-ai/dsh-client-test-runtime'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import { createAssistantService } from '../../yuanshu-workbench/src/client/app/assistant-service.ts'
import { apply, inject } from '../src/client/index.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-workbench/client', async () => {
  const geometry = await import('../../yuanshu-workbench/src/client/app/use-floating-assistant.ts')
  const handles = await import('../../yuanshu-workbench/src/client/app/FloatingAssistantHandles.tsx')
  const workspace = await import('../../yuanshu-workbench/src/client/app/AssistantWorkspace.tsx')
  const tree = await import('../../yuanshu-workbench/src/client/app/RailWorkspaceTree.tsx')
  const { zh } = await import('../../yuanshu-workbench/src/client/core/locales/locales.ts')
  return { ...geometry, ...handles, ...workspace, ...tree, workbenchChinese: zh }
})
const runtimes: SlotTestRuntime[] = []
afterEach(async () => {
  cleanup()
  for (const runtime of runtimes.splice(0)) await runtime.dispose()
  localStorage.clear()
})
async function setup() {
  const runtime = await SlotTestRuntime.create(); runtimes.push(runtime)
  const id = await runtime.sessions.add({ id: 'assistant-test' })
  const ref = runtime.sessions.retain(id, { source: 'testFixture', facets: { conversation: true } })
  const openSession = vi.fn(async () => ref)
  const service = createAssistantService({ openSession, openExisting: async () => ref, createSession: async () => ref })
  runtime.ctx.provide('yuanshuAssistant', service)
  await runtime.declare({ 'shell.overlay': { kind: 'list', scope: 'root' } })
  const feature = await runtime.mount({ inject, apply })
  await runtime.mount({ inject: ['slots'], apply(ctx) {
    ctx.slots.inject('yuanshu.ai.conversation', () => ctx.slots.register({
      name: 'yuanshu.ai.conversation', priority: -1,
    }, () => <div><textarea aria-label="消息" /><button type="button">发送</button></div>))
  } })
  runtime.renderSlot('shell.overlay', {})
  return { runtime, service, openSession, feature }
}
const panel = brandString<MainPanelId>('project-test')
it('非对话页面默认仅 AI 按钮，点击后才打开会话；回到对话页面隐藏浮窗', async () => {
  const { runtime, service, openSession, feature } = await setup()
  expect(screen.queryByRole('button', { name: '打开智能问答' })).toBeNull()
  act(() => { runtime.panelInfo.set({ activePanelId: panel }) })
  expect(openSession).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '打开智能问答' }))
  await screen.findByRole('textbox', { name: '消息' })
  expect(openSession).toHaveBeenCalledTimes(1)
  act(() => { runtime.panelInfo.set({ activePanelId: null }) })
  expect(screen.queryByRole('complementary', { name: '智能问答' })).toBeNull()
  act(() => { runtime.panelInfo.set({ activePanelId: panel }) })
  expect(screen.getByRole('textbox', { name: '消息' })).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '收起智能问答' }))
  expect(screen.getByRole('button', { name: '打开智能问答' })).toBeDefined()
  await feature.dispose()
  expect(service.active.getSnapshot()).toBe(false)
  expect(screen.queryByRole('button', { name: '打开智能问答' })).toBeNull()
})
it('连接失败保留浮窗和重试按钮，成功后可八方向缩放并恢复尺寸', async () => {
  const { runtime, openSession } = await setup()
  act(() => { runtime.panelInfo.set({ activePanelId: panel }) })
  openSession.mockRejectedValueOnce(new Error('连接暂时不可用'))
  fireEvent.click(screen.getByRole('button', { name: '打开智能问答' }))
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: '重试连接' }))
  await screen.findByRole('textbox', { name: '消息' })
  const handle = screen.getByRole('separator', { name: '从右下角调整智能问答大小' })
  fireEvent.keyDown(handle, { key: 'ArrowLeft' })
  await waitFor(() => { expect(localStorage.getItem('yuanshu-workbench-floating-assistant-bounds')).toBeTruthy() })
  const width = screen.getByRole('complementary', { name: '智能问答' }).style.width
  fireEvent.click(screen.getByRole('button', { name: '收起智能问答' }))
  fireEvent.click(screen.getByRole('button', { name: '打开智能问答' }))
  expect(screen.getByRole('complementary', { name: '智能问答' }).style.width).toBe(width)
})
it('切换账号清空浮窗与上次会话，后续重新连接当前账号', async () => {
  const { runtime, service, openSession } = await setup()
  act(() => { runtime.panelInfo.set({ activePanelId: panel }) })
  fireEvent.click(screen.getByRole('button', { name: '打开智能问答' }))
  await screen.findByRole('textbox', { name: '消息' })
  act(() => { service.reset() })
  expect(screen.queryByRole('textbox', { name: '消息' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '打开智能问答' }))
  await waitFor(() => { expect(openSession).toHaveBeenCalledTimes(2) })
})

it('业务请求主动唤起浮窗并传入当前事项描述', async () => {
  const { runtime, service, openSession } = await setup()
  act(() => { runtime.panelInfo.set({ activePanelId: panel }); service.request('检查项目当前风险', 'project') })
  await screen.findByRole('textbox', { name: '消息' })
  expect(openSession).toHaveBeenCalledWith('project', '检查项目当前风险')
})
