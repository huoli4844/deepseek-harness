// @vitest-environment jsdom
/** 工作台导航联动：动态菜单、真实回执、项目参数和编辑阻断，不连接真实后台。 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useWorkbenchNavigation } from '../src/client/navigation/use-navigation.ts'
import { navigationTargets } from '../src/client/navigation/viewmodel.ts'
import { visibleRoleMenus } from '../src/client/core/role-menu-visibility.ts'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'

const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = key => strings[key] ?? key
const targets = [{ id: 'procurement-center', title: '采购工作台' },
  { id: 'project-operations', title: '项目管理', tabs: [{ id: 'documents', title: '文档生成' }] }]
beforeEach(() => { localStorage.setItem('workbench-client-token', 'token'); localStorage.setItem('yuanshu-active-tenant', '1') })
afterEach(() => { localStorage.clear(); cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
it('从当前岗位导航获取目录，并将已迁移的采购中心保留为外部面板目标', () => {
  const result = navigationTargets(visibleRoleMenus(true, ['采购专员'], [], true), t)
  expect(result.some(item => item.id === 'procurement-center')).toBe(true)
  expect(result.some(item => item.id === 'human-center')).toBe(false)
  expect(result.some(item => item.id === 'priorities')).toBe(false)
  expect(result.find(item => item.id === 'project-operations')?.tabs?.some(tab => tab.id === 'documents')).toBe(true)
})
it('指定项目经接口校验后传给页面，页面确认前不报告成功', async () => {
  const posts: unknown[] = []
  let issued = false
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/projects/')) return Response.json({ code: 200, data: { project: { code: 'P001', name: '项目甲' } } })
    if (url.includes('/pending')) {
      const result = issued ? null : { id: 'n1', target: 'project-operations', projectCode: 'P001', tab: 'documents' }
      issued = true
      return Response.json({ data: result })
    }
    posts.push(JSON.parse(typeof init?.body === 'string' ? init.body : 'null'))
    return Response.json({ data: true })
  }))
  const open = vi.fn()
  const hook = renderHook(() => useWorkbenchNavigation('session', targets, 'dashboard', open))
  await waitFor(() => { expect(hook.result.current?.project?.code).toBe('P001') })
  expect(open).toHaveBeenCalledWith('project-operations')
  expect(posts.some(item => typeof item === 'object' && item !== null && 'state' in item)).toBe(false)
  act(() => { hook.result.current?.complete() })
  await waitFor(() => { expect(posts).toContainEqual({ id: 'n1', state: 'completed', message: '已打开项目管理' }) })
})
it('有打开的表单时拒绝跳转，原页面保留', async () => {
  const dialog = document.createElement('div'); dialog.setAttribute('role', 'dialog'); document.body.append(dialog)
  vi.spyOn(dialog, 'getClientRects').mockReturnValue(Object.assign([new DOMRect()], { item: () => new DOMRect() }))
  const posts: unknown[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/pending')) return Response.json({ data: { id: 'n2', target: 'procurement-center' } })
    posts.push(JSON.parse(typeof init?.body === 'string' ? init.body : 'null')); return Response.json({ data: true })
  }))
  const open = vi.fn()
  renderHook(() => useWorkbenchNavigation('session', targets, 'dashboard', open))
  await waitFor(() => { expect(posts).toContainEqual({ id: 'n2', state: 'blocked', message: '请先保存或关闭当前表单，再请求跳转' }) })
  expect(open).not.toHaveBeenCalled()
  dialog.remove()
})

it('普通页面要实际切换视图后才回传成功', async () => {
  const posts: unknown[] = []
  let issued = false
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/pending')) {
      const data = issued ? null : { id: 'n3', target: 'procurement-center' }
      issued = true
      return Response.json({ data })
    }
    posts.push(JSON.parse(typeof init?.body === 'string' ? init.body : 'null'))
    return Response.json({ data: true })
  }))
  const open = vi.fn()
  const hook = renderHook(({ current }) => useWorkbenchNavigation('session', targets, current, open),
    { initialProps: { current: 'dashboard' } })
  await waitFor(() => { expect(open).toHaveBeenCalledWith('procurement-center') })
  hook.rerender({ current: 'procurement-center' })
  await waitFor(() => { expect(posts).toContainEqual({ id: 'n3', state: 'completed', message: '已打开采购工作台' }) })
})
