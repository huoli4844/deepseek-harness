// @vitest-environment jsdom
/** 真实 Loader 装配验证：按会话填草稿、卸载清理和租户隔离，不访问业务服务。 */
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

const tenant = vi.hoisted(() => ({ enabled: true }))
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  const localeContext = await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
  return { ...localeContext, isHangyuTenant: () => tenant.enabled }
})
import { apply, inject } from '../src/client/index.ts'

afterEach(() => { tenant.enabled = true })

it('通过发布补丁装配建议，填入当前会话且不自动发送，卸载移除插槽', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'yuanshu-home-'))
  const ctx = new Context()
  try {
    await writeFile(join(folder, 'cordis.yml'), "- name: '@deepseek-ai/dsh-yuanshu-conversation-home'\n")
    ctx.baseUrl = `${pathToFileURL(folder).href}/`
    await ctx.plugin(SlotRegistry)
    const slots = ctx.get('slots')!
    slots.register({ name: 'root', children: {
      'conversation.hero.suggestions': { kind: 'list', scope: 'session' },
    } } as never, () => null)
    const focus = vi.fn()
    const submit = vi.fn()
    const initialize = vi.fn(() => 'applied')
    const scope = { get: () => ({ input: { requestDraftInitialization: initialize, for: () => ({ focus, submit }) } }) }
    const binding = { marker: '当前会话' }
    ctx.provide('sessions', { scope: () => scope, binding: () => binding } as never)
    ctx.provide('locale', new LocaleRuntime(ctx))
    await ctx.plugin(Loader)
    ctx.loader.builtins.include = Include
    ctx.loader.internal = { version: 'v2', async import() { return { name: 'yuanshu-conversation-home', inject, apply } } } as never
    await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(join(folder, 'cordis.yml')).href } })
    await ctx.loader.await()
    const entries = slots.entries('conversation.hero.suggestions')
    expect(entries.map(entry => entry.options.id)).toEqual(['yuanshu-conversation-home'])
    const factory = entries[0]!.inject
    if (typeof factory !== 'function') throw new Error('建议未注册输入动作')
    const actions = factory('test-session' as never) as { onSelect: (prompt: string) => void }
    actions.onSelect('查看今日待确认事项')
    expect(initialize).toHaveBeenCalledWith(binding, { prompt: '查看今日待确认事项', whenDraftExists: 'keep' })
    expect(focus).toHaveBeenCalledTimes(1)
    initialize.mockReturnValue('preserved')
    actions.onSelect('第二个问题')
    expect(focus).toHaveBeenCalledTimes(1)
    expect(submit).not.toHaveBeenCalled()
    const entry = [...ctx.loader.entries()].find(row => row.options.name === '@deepseek-ai/dsh-yuanshu-conversation-home')
    if (!entry?.fiber) throw new Error('新对话建议未装配')
    await entry.fiber.dispose()
    expect(slots.entries('conversation.hero.suggestions')).toHaveLength(0)
  } finally {
    await ctx.fiber.dispose()
    await rm(folder, { recursive: true, force: true })
  }
})

it('非航宇租户不注册业务开场建议', () => {
  tenant.enabled = false
  const effect = vi.fn()
  apply({ effect } as unknown as Context)
  expect(effect).not.toHaveBeenCalled()
})
