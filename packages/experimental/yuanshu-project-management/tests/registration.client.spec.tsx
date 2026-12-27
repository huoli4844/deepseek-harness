// @vitest-environment jsdom
/** 项目管理插件注册：验证主面板与侧栏入口注册、助手回调按 project 角色转发并在卸载后释放。 */
import { Context } from '@deepseek-ai/cordis'
import { createElement, type ReactNode } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

interface WorkbenchProps {
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly t?: unknown
}

const captured = vi.hoisted(() => ({ props: undefined as WorkbenchProps | undefined }))
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({
      isHangyuTenant: () => false,
      workbenchChinese: {},
    }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { apply, inject } from '../src/client/index.ts'

vi.mock('../src/client/modules/platform-home/ProjectWorkbench.tsx', () => ({
  ProjectWorkbench: (props: WorkbenchProps) => { captured.props = props; return null },
}))

afterEach(() => { cleanup(); captured.props = undefined; localStorage.clear() })

it('注册主面板与侧栏入口，渲染后把助手请求按 project 角色转发并在卸载后释放', async () => {
  const request = vi.fn()
  const registered: { readonly name: string; readonly id?: string; readonly key?: string }[] = []
  let mainComponent: (() => ReactNode) | undefined
  const context = new Context()
  context.provide('slots', {
    inject: (_name: string, callback: () => () => void) => callback(),
    register: (options: { readonly name: string; readonly id?: string; readonly key?: string },
      component: () => ReactNode) => {
      registered.push(options)
      if (options.name === 'main') mainComponent = component
      return () => { const index = registered.indexOf(options); if (index >= 0) registered.splice(index, 1) }
    },
  } as never)
  context.provide('layout', {} as never)
  context.provide('yuanshuAssistant', { request } as never)
  const fiber = context.plugin({ inject, apply })
  try {
    await fiber.await()
    expect(registered.map(item => `${item.name}:${item.key ?? item.id}`)).toEqual([
      'main:yuanshu-project-management', 'sidebar.panellist:yuanshu-project-management',
    ])
    if (mainComponent === undefined) throw new Error('项目主面板组件未注册')
    const view = render(createElement(mainComponent))
    const assistant = captured.props?.onAskAssistant
    if (assistant === undefined) throw new Error('项目主面板未传入助手回调')
    assistant('汇总当前项目/任务风险')
    expect(request).toHaveBeenCalledWith('汇总当前项目/任务风险', 'project')
    expect(typeof captured.props?.t).toBe('function')
    view.unmount()
    await fiber.dispose()
    expect(registered).toHaveLength(0)
  } finally {
    await fiber.dispose()
    await context.fiber.dispose()
  }
})
