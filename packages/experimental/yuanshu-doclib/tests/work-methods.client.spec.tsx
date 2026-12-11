// @vitest-environment jsdom
/** 资料中心工作方法切换回归；复用本地文件桩，不连接云端。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DoclibWorkbench } from '../src/client/DoclibWorkbench.tsx'
import { sessionsStub, remoteStub, t } from './support.client.ts'
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); vi.unstubAllGlobals() })
it('左侧工作方法显示静态业务链路，切回个人文件恢复列表', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: [] })))
  render(<DoclibWorkbench t={t} sessions={sessionsStub()} remote={remoteStub()} />)
  await screen.findByText('README.md')
  fireEvent.click(screen.getByRole('button', { name: '工作方法', exact: true }))
  expect(screen.getByRole('group', { name: '工作方法展示方式' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '静态业务链路' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: '业务流程图谱' })).toBeTruthy()
  expect(screen.queryByText('README.md')).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: t('doclib.tab.personal'), exact: true }))
  expect(await screen.findByText('README.md')).toBeTruthy()
  expect(screen.queryByRole('group', { name: '工作方法展示方式' })).toBeNull()
})
