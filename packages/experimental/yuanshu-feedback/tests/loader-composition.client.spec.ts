/** 反馈真实 Loader 组合：不加载工作台，验证全局入口独立注册和卸载。 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Include from '@deepseek-ai/cordis-plugin-include'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { afterEach, expect, it, vi } from 'vitest'
import { apply, inject } from '../src/client/index.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({ isHangyuTenant: () => false }))
vi.mock('../src/client/FeedbackOverlay.tsx', () => ({ FeedbackOverlay: () => null }))

let rootDir: string | undefined
let context: Context | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (rootDir) await rm(rootDir, { recursive: true, force: true })
  rootDir = undefined
})

it('未加载工作台的真实 Loader 注册反馈入口，卸载清理全局浮层', { timeout: 60_000 }, async () => {
  rootDir = await mkdtemp(join(tmpdir(), 'yuanshu-feedback-loader-'))
  const configPath = join(rootDir, 'cordis.yml')
  await writeFile(configPath, "- name: '@deepseek-ai/dsh-yuanshu-feedback'\n")

  context = new Context()
  context.baseUrl = `${pathToFileURL(rootDir).href}/`
  await context.plugin(SlotRegistry)
  const slots = context.get('slots')!
  slots.register({ name: 'root', inject: () => ({}), children: {
    'shell.overlay': { kind: 'list', scope: 'root' },
  } }, ({ renderSlot }) => { void renderSlot; return null })

  await context.plugin(Loader)
  context.loader.builtins.include = Include
  const module = { name: 'yuanshu-feedback', inject, apply }
  context.loader.internal = {
    version: 'v2',
    async import(specifier: string) {
      if (specifier !== '@deepseek-ai/dsh-yuanshu-feedback') throw new Error(`unexpected import: ${specifier}`)
      return module
    },
  } as unknown as NonNullable<typeof context.loader.internal>
  await context.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
  await context.loader.await()

  expect(slots.entries('shell.overlay').map(entry => entry.options.id)).toContain('yuanshu-feedback')
  expect(context.get('yuanshuAssistant')).toBeUndefined()
  const entry = [...context.loader.entries()].find(row => row.options.name === '@deepseek-ai/dsh-yuanshu-feedback')
  if (!entry?.fiber) throw new Error('反馈插件未由 Loader 启动')
  await entry.fiber.dispose()
  expect(slots.entries('shell.overlay')).toHaveLength(0)
})
