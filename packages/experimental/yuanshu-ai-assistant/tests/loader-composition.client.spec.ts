/** 智能问答真实 Loader 组合：读取 profile 后注册全局浮窗，停用时释放能力。 */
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
import { apply, inject } from '../src/client/index.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  const localeContext = await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
  return { ...localeContext, isHangyuTenant: () => false }
})

vi.mock('../src/client/AssistantOverlay.tsx', () => ({ AssistantOverlay: () => null }))

let rootDir: string | undefined
let context: Context | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (rootDir) await rm(rootDir, { recursive: true, force: true })
  rootDir = undefined
})

it('真实 Loader 注册独立问答插件，全局浮窗和启用状态随卸载清理', { timeout: 60_000 }, async () => {
  rootDir = await mkdtemp(join(tmpdir(), 'yuanshu-assistant-loader-'))
  const configPath = join(rootDir, 'cordis.yml')
  await writeFile(configPath, "- name: '@deepseek-ai/dsh-yuanshu-ai-assistant'\n")

  context = new Context()
  context.baseUrl = `${pathToFileURL(rootDir).href}/`
  await context.plugin(SlotRegistry)
  const active = vi.fn()
  context.provide('yuanshuAssistant', { active: { set: active } } as never)
  context.provide('locale', new LocaleRuntime(context))
  const slots = context.get('slots')!
  slots.register({ name: 'root', inject: () => ({}), children: {
    'shell.overlay': { kind: 'list', scope: 'root' },
  } }, ({ renderSlot }) => { void renderSlot; return null })

  await context.plugin(Loader)
  context.loader.builtins.include = Include
  const module = { name: 'yuanshu-ai-assistant', inject, apply }
  context.loader.internal = {
    version: 'v2',
    async import(specifier: string) {
      if (specifier !== '@deepseek-ai/dsh-yuanshu-ai-assistant') throw new Error(`unexpected import: ${specifier}`)
      return module
    },
  } as unknown as NonNullable<typeof context.loader.internal>
  await context.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
  await context.loader.await()

  expect(slots.entries('shell.overlay').map(entry => entry.options.id)).toContain('yuanshu-ai-assistant')
  expect(active).toHaveBeenLastCalledWith(true)
  const entry = [...context.loader.entries()].find(row => row.options.name === '@deepseek-ai/dsh-yuanshu-ai-assistant')
  if (!entry?.fiber) throw new Error('问答插件未由 Loader 启动')
  await entry.fiber.dispose()
  expect(slots.entries('shell.overlay')).toHaveLength(0)
  expect(active).toHaveBeenLastCalledWith(false)
})
