/** 采购插件真实 Loader 组合：通过 profile 配置加载插件并检查 Harness 主面板、侧栏入口与采购助手回调。 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Include from '@deepseek-ai/cordis-plugin-include'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { apply, inject } from '../src/client/index.ts'

type PanelProps = { readonly onAskAssistant?: (prompt: string) => void } | undefined
const captured = vi.hoisted(() => ({ props: undefined as PanelProps }))
vi.mock('../src/client/Panel.tsx', () => ({
  Panel: (props: PanelProps) => { captured.props = props; return null },
}))

let rootDir: string | undefined
let context: Context | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (rootDir) await rm(rootDir, { recursive: true, force: true })
  rootDir = undefined
})

it('由真实 Loader 读取 profile 后注册采购一级面板，停用后释放入口', { timeout: 60_000 }, async () => {
  rootDir = await mkdtemp(join(tmpdir(), 'yuanshu-procurement-loader-'))
  const configPath = join(rootDir, 'cordis.yml')
  await writeFile(configPath, "- name: '@deepseek-ai/dsh-yuanshu-procurement-center'\n")

  context = new Context()
  context.baseUrl = `${pathToFileURL(rootDir).href}/`
  await context.plugin(SlotRegistry)
  context.provide('layout', { selectPanel() {}, panelInfo: { getSnapshot: () => ({ activePanelId: null }) } } as never)
  const slots = context.get('slots')!
  slots.register({ name: 'root', inject: () => ({}), children: {
    main: { kind: 'keyed', scope: 'root' },
    'sidebar.panellist': { kind: 'list', scope: 'root' },
  } }, ({ renderSlot }) => { void renderSlot; return null })

  await context.plugin(Loader)
  context.loader.builtins.include = Include
  const module = { name: 'yuanshu-procurement-center', inject, apply }
  context.loader.internal = {
    version: 'v2',
    async import(specifier: string) {
      if (specifier !== '@deepseek-ai/dsh-yuanshu-procurement-center') throw new Error(`unexpected import: ${specifier}`)
      return module
    },
  } as unknown as NonNullable<typeof context.loader.internal>
  await context.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
  await context.loader.await()

  expect(slots.entries('main').map(row => row.options.key)).toContain('yuanshu-procurement-center')
  expect(slots.entries('sidebar.panellist').map(row => row.options.id)).toContain('yuanshu-procurement-center')
  expect(slots.entries('sidebar.panellist')[0]?.options.group).toEqual({ id: 'yuanshu-business-center', label: '业务工作台' })
  const mainEntry = slots.entries('main').find(row => row.options.key === 'yuanshu-procurement-center')
  if (!mainEntry) throw new Error('采购主面板未注册')
  renderToStaticMarkup(createElement(mainEntry.component as ComponentType))
  // 未挂载采购助手时点击回调应保持静默，不影响其他主面板渲染。
  expect(() => { captured.props?.onAskAssistant?.('测试问题') }).not.toThrow()
  const requests: { readonly prompt?: string; readonly role?: string }[] = []
  context.provide('yuanshuAssistant', {
    request: (prompt?: string, role?: string) => {
      requests.push({ ...(prompt === undefined ? {} : { prompt }), ...(role === undefined ? {} : { role }) })
    },
  } as never)
  captured.props?.onAskAssistant?.('汇总当前订单交付进展')
  expect(requests).toEqual([{ prompt: '汇总当前订单交付进展', role: 'procurement' }])
  const entry = [...context.loader.entries()].find(row => row.options.name === '@deepseek-ai/dsh-yuanshu-procurement-center')
  if (!entry?.fiber) throw new Error('采购插件未由 Loader 启动')
  await entry.fiber.dispose()
  expect(slots.entries('main').map(row => row.options.key)).not.toContain('yuanshu-procurement-center')
  expect(slots.entries('sidebar.panellist').map(row => row.options.id)).not.toContain('yuanshu-procurement-center')
})
