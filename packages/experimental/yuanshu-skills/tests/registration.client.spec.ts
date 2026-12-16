// @vitest-environment jsdom
/** 元枢市场在航宇和其他租户下均注册主面板与侧栏入口。 */
import { Context } from '@deepseek-ai/cordis'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { afterEach, expect, it, vi } from 'vitest'
import { apply, inject } from '../src/client/index.ts'

vi.mock('../src/client/SkillsMarket.tsx', () => ({ SkillsMarket: () => null }))
afterEach(() => { localStorage.clear() })

async function mount() {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry)
  ctx.provide('locale', new LocaleRuntime(ctx))
  ctx.provide('layout', {} as never)
  const slots = ctx.get('slots')!
  slots.register({ name: 'root', inject: () => ({}), children: {
    main: { kind: 'keyed', scope: 'root' }, 'sidebar.panellist': { kind: 'list', scope: 'root' },
  } }, ({ renderSlot }) => { void renderSlot; return null })
  const plugin = ctx.plugin({ inject, apply })
  await plugin.await()
  return { plugin, slots }
}

it('航宇智造租户显示元枢市场页面', async () => {
  localStorage.setItem('yuanshu-active-tenant', '12')
  localStorage.setItem('yuanshu-login-landing', '12:yuanshu-hangyu')
  const { plugin, slots } = await mount()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-skills'])
  expect(slots.entries('sidebar.panellist').map(entry => entry.options.id)).toEqual(['yuanshu-skills'])
  await plugin.dispose()
})

it('其他租户也显示元枢市场页面', async () => {
  localStorage.setItem('yuanshu-active-tenant', '3')
  localStorage.setItem('yuanshu-login-landing', '3:conversation')
  const { plugin, slots } = await mount()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-skills'])
  await plugin.dispose()
})
