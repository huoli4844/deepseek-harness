// @vitest-environment jsdom
/** 独立问答用户路径：按需启动、页面切换、错误重试、几何持久化与插件清理。 */
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { SlotTestRuntime } from '@deepseek-ai/dsh-client-test-runtime'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import { createAssistantService } from '../../yuanshu-platform-core/src/client/app/assistant-service.ts'
import { apply, inject } from '../src/client/index.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  const geometry = await import('../../yuanshu-platform-core/src/client/app/use-floating-assistant.ts')
  const handles = await import('../../yuanshu-platform-core/src/client/app/FloatingAssistantHandles.tsx')
  const workspace = await import('../../yuanshu-platform-core/src/client/app/AssistantWorkspace.tsx')
  const tree = await import('../../yuanshu-platform-core/src/client/app/RailWorkspaceTree.tsx')
  const localeContext = await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
  const { zh } = await import('../../yuanshu-platform-core/src/client/core/locales/locales.ts')
  const { isHangyuTenant } = await import('../../yuanshu-platform-core/src/client/app/startup-panel.ts')
  return { ...geometry, ...handles, ...workspace, ...tree, ...localeContext, workbenchChinese: zh, isHangyuTenant }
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
  const service = createAssistantService({ identityGuard: () => () => true,
    openSession, openExisting: async () => ref, createSession: async () => ref, account: async () => '1:1' })
  runtime.ctx.provide('yuanshuAssistant', service)
  const locale = new LocaleRuntime(runtime.ctx)
  locale.setLocale('zh')
  runtime.ctx.provide('locale', locale)
  await runtime.declare({ 'shell.overlay': { kind: 'list', scope: 'root' } })
  const feature = await runtime.mount({ inject, apply })
  await runtime.mount({ inject: ['slots'], apply(ctx) {
    ctx.slots.inject('yuanshu.ai.conversation', () => ctx.slots.register({
      name: 'yuanshu.ai.conversation', priority: -1,
    }, () => <div><textarea aria-label="消息" /><button type="button">发送</button></div>))
  } })
  runtime.renderSlot('shell.overlay', {})
  return { runtime, service, openSession, feature, locale }
}
const panel = brandString<MainPanelId>('project-test')
it('默认无独立 AI 按钮，收到请求后打开问答且不随面板切换消失', async () => {
  const { runtime, service, openSession, feature } = await setup()
  expect(screen.queryByRole('button', { name: '打开智能问答' })).toBeNull()
  expect(openSession).not.toHaveBeenCalled()
  act(() => { service.request() })
  await screen.findByRole('textbox', { name: '消息' })
  expect(openSession).toHaveBeenCalledTimes(1)
  act(() => { runtime.panelInfo.set({ activePanelId: null }) })
  expect(screen.getByRole('complementary', { name: '智能问答' })).toBeDefined()
  act(() => { runtime.panelInfo.set({ activePanelId: panel }) })
  expect(screen.getByRole('textbox', { name: '消息' })).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '收起智能问答' }))
  expect(screen.queryByRole('complementary', { name: '智能问答' })).toBeNull()
  expect(screen.queryByRole('button', { name: '打开智能问答' })).toBeNull()
  await feature.dispose()
  expect(service.active.getSnapshot()).toBe(false)
  expect(screen.queryByRole('button', { name: '打开智能问答' })).toBeNull()
})
it('连接失败保留浮窗和重试按钮，成功后可八方向缩放并恢复尺寸', async () => {
  const { runtime, service, openSession } = await setup()
  act(() => { runtime.panelInfo.set({ activePanelId: panel }) })
  openSession.mockRejectedValueOnce(new Error('连接暂时不可用'))
  act(() => { service.request() })
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: '重试连接' }))
  await screen.findByRole('textbox', { name: '消息' })
  const handle = screen.getByRole('separator', { name: '从右下角调整智能问答大小' })
  fireEvent.keyDown(handle, { key: 'ArrowLeft' })
  await waitFor(() => { expect(localStorage.getItem('yuanshu-workbench-floating-assistant-bounds')).toBeTruthy() })
  const width = screen.getByRole('complementary', { name: '智能问答' }).style.width
  fireEvent.click(screen.getByRole('button', { name: '收起智能问答' }))
  act(() => { service.request() })
  expect(screen.getByRole('complementary', { name: '智能问答' }).style.width).toBe(width)
})
it('切换账号清空浮窗与上次会话，后续重新连接当前账号', async () => {
  const { runtime, service, openSession } = await setup()
  act(() => { runtime.panelInfo.set({ activePanelId: panel }) })
  act(() => { service.request() })
  await screen.findByRole('textbox', { name: '消息' })
  act(() => { service.reset() })
  expect(screen.queryByRole('textbox', { name: '消息' })).toBeNull()
  act(() => { service.request() })
  await waitFor(() => { expect(openSession).toHaveBeenCalledTimes(2) })
})

it('业务请求主动唤起浮窗并传入当前事项描述', async () => {
  const { runtime, service, openSession } = await setup()
  act(() => { runtime.panelInfo.set({ activePanelId: panel }); service.request('检查项目当前风险', 'project') })
  await screen.findByRole('textbox', { name: '消息' })
  expect(openSession).toHaveBeenCalledWith('project', '检查项目当前风险')
})


it('航宇智造租户同样加载通用智能问答浮窗', async () => {
  localStorage.setItem('yuanshu-active-tenant', '12')
  localStorage.setItem('yuanshu-login-landing', '12:yuanshu-hangyu')
  const { runtime, service, feature } = await setup()
  expect(runtime.slots.entries('shell.overlay')).toHaveLength(1)
  expect(service.active.getSnapshot()).toBe(true)
  await feature.dispose()
})

it('切换语言后已挂载的问答浮窗立即显示英文标题与操作', async () => {
  const { service, locale } = await setup()
  act(() => { service.request() })
  await screen.findByRole('textbox', { name: '消息' })
  expect(screen.getByRole('complementary', { name: '智能问答' })).toBeDefined()
  act(() => { locale.setLocale('en') })
  expect(screen.getByRole('complementary', { name: 'AI assistant' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Collapse AI assistant' })).toBeDefined()
})
