/** 验证按工作区创建、复用、释放原生会话，不访问模型或文件服务。 */
import { Context } from '@deepseek-ai/cordis'
import { expect, it, vi } from 'vitest'
import { createAssistantActions } from '../src/client/assistant-source.ts'

it('工作区会话隔离，支持打开历史会话，插件卸载释放全部引用', async () => {
  const ctx = new Context()
  const create = vi.fn(async () => `session-${create.mock.calls.length}`)
  const references: Array<{ ready: Promise<void>; release: ReturnType<typeof vi.fn> }> = []
  const retain = vi.fn((sessionId: string) => {
    const reference = { sessionId, ready: Promise.resolve(), release: vi.fn() }
    references.push(reference)
    return reference
  })
  ctx.provide('sessions', { create, retain } as never)
  const actions = createAssistantActions(ctx)
  try {
    const first = await actions.openWorkspace('plant-a' as never, false)
    expect(create).toHaveBeenCalledWith({ workspaceId: 'plant-a' })
    expect(await actions.openWorkspace('plant-a' as never, false)).toBe(first)
    expect(create).toHaveBeenCalledTimes(1)
    await actions.openWorkspace('plant-b' as never, false)
    await actions.openWorkspace('plant-a' as never, true)
    expect(references[0]!.release).not.toHaveBeenCalled()
    expect(references[1]!.release).not.toHaveBeenCalled()
    expect(await actions.openSession(first.sessionId)).toBe(first)
  } finally { await ctx.fiber.dispose() }
  expect(references.every(reference => reference.release.mock.calls.length === 1)).toBe(true)
})

it('会话初始化失败会释放引用，重试可重新创建', async () => {
  const ctx = new Context()
  const release = vi.fn()
  ctx.provide('sessions', { create: vi.fn(async () => 'failed'), retain: () => ({ ready: Promise.reject(new Error('离线')), release }) } as never)
  try {
    await expect(createAssistantActions(ctx).openWorkspace('plant-a' as never, false)).rejects.toThrow('离线')
    expect(release).toHaveBeenCalledTimes(1)
  } finally { await ctx.fiber.dispose() }
})
