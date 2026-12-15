// @vitest-environment jsdom
/** 资料中心基础分支入口回归；旧跳转请求不能显示工作方法页面。 */
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DoclibWorkbench } from '../src/client/DoclibWorkbench.tsx'
import { sessionsStub, remoteStub, t } from './support.client.ts'

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); vi.unstubAllGlobals() })

it('基础分支隐藏工作方法，旧存储与跳转事件保持网盘页面', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  sessionStorage.setItem('yuanshu-doclib-open', 'work-methods')
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 0, data: { entries: [], path: [], total: 0 } })))
  render(<DoclibWorkbench t={t} sessions={sessionsStub()} remote={remoteStub()} />)
  await screen.findByRole('table')
  const navigation = within(screen.getByRole('navigation', { name: '资料库' }))
  expect(navigation.queryByRole('button', { name: '工作方法' })).toBeNull()
  expect(navigation.getByRole('button', { name: '个人网盘' }).getAttribute('aria-current')).toBe('page')
  act(() => { window.dispatchEvent(new Event('yuanshu-doclib-open')) })
  expect(screen.queryByRole('group', { name: '工作方法展示方式' })).toBeNull()
  expect(screen.queryByRole('button', { name: '静态业务链路' })).toBeNull()
  expect(screen.getByRole('table')).toBeTruthy()
})
