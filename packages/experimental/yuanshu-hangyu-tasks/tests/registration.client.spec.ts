// @vitest-environment jsdom
/** 真实 Loader 组合验证：只在航宇租户注册独立待办导航。 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Include from '@deepseek-ai/cordis-plugin-include'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { afterEach, expect, it, vi } from 'vitest'

const tenant = vi.hoisted(() => ({ isHangyu: false }))
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  const localeContext = await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
  return { ...localeContext, isHangyuTenant: () => tenant.isHangyu }
})
vi.mock('../src/client/Container.tsx', () => ({ Container: () => null }))
import { apply, inject } from '../src/client/index.ts'

let directory: string | undefined
let context: Context | undefined
afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  tenant.isHangyu = false
  if (directory !== undefined) await rm(directory, { recursive: true, force: true })
  directory = undefined
})

it.each([true, false])('航宇租户=%s 时按租户范围注册一级待办入口', async (isHangyu) => {
  tenant.isHangyu = isHangyu
  directory = await mkdtemp(join(tmpdir(), 'yuanshu-hangyu-tasks-loader-'))
  await writeFile(join(directory, 'cordis.yml'), "- name: '@deepseek-ai/dsh-yuanshu-hangyu-tasks'\n")
  const ctx = new Context()
  context = ctx
  ctx.baseUrl = `${pathToFileURL(directory).href}/`
  await ctx.plugin(SlotRegistry)
  const slots = ctx.get('slots')!
  slots.register({ name: 'root', inject: () => ({}), children: {
    main: { kind: 'keyed', scope: 'root' },
    'sidebar.panellist': { kind: 'list', scope: 'root' },
  } }, ({ renderSlot }) => { void renderSlot; return null })
  ctx.provide('layout', {} as never)
  const locale = new LocaleRuntime(ctx)
  locale.setLocale('zh')
  ctx.provide('locale', locale)
  await ctx.plugin(Loader)
  ctx.loader.builtins.include = Include
  ctx.loader.internal = { version: 'v2', async import() { return { name: 'yuanshu-hangyu-tasks', inject, apply } } } as never
  await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(join(directory, 'cordis.yml')).href } })
  await ctx.loader.await()
  expect(slots.entries('sidebar.panellist').map(entry => entry.options.id))
    .toEqual(isHangyu ? ['yuanshu-hangyu-tasks'] : [])
  const label = slots.entries('sidebar.panellist')[0]?.options.label
  if (isHangyu) {
    expect(typeof label === 'function' ? label() : label).toBe('待办事项')
    locale.setLocale('en')
    expect(typeof label === 'function' ? label() : label).toBe('Todos')
  }
  const entry = [...ctx.loader.entries()].find(row => row.options.name === '@deepseek-ai/dsh-yuanshu-hangyu-tasks')
  if (!entry?.fiber) throw new Error('航宇待办插件未装配')
  await entry.fiber.dispose()
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
})
