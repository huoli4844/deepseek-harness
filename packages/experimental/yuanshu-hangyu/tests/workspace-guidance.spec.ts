/** 检索引导只绑定实际工作区资料，验证缺失、损坏和符号链接越界均不启用。 */
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, vi } from 'vitest'
import { discoverHangyuWorkspace, hangyuWorkspaceGuidance, registerWorkspaceGuidance } from '../src/workspace-guidance.ts'
import { Context } from '@deepseek-ai/cordis'
import type { PromptSection } from '@deepseek-ai/dsh-system-prompt'

const manifest = JSON.stringify({ kind: 'prototype-snapshot', primaryScenario: 'brain-four-factories-2026-12-07' })

it('识别资料包作为根或放在工作区中，直接提问无需用户输入文件名', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-discovery-'))
  try {
    expect(discoverHangyuWorkspace(root)).toBeUndefined()
    await writeFile(join(root, 'manifest.json'), manifest)
    expect(discoverHangyuWorkspace(root)).toBe('.')
    await rm(join(root, 'manifest.json'))
    await mkdir(join(root, '航宇智造运营资料包'))
    await writeFile(join(root, '航宇智造运营资料包/manifest.json'), manifest)
    expect(discoverHangyuWorkspace(root)).toBe('航宇智造运营资料包')
    expect(hangyuWorkspaceGuidance('航宇智造运营资料包')).toContain('无需用户先报文件名')
    expect(hangyuWorkspaceGuidance('.')).toContain('没有工具或检索失败不能编造结果')
    expect(hangyuWorkspaceGuidance('.')).toContain('优先读取检索入口.md')
    expect(hangyuWorkspaceGuidance('.')).toContain('indexes/records.jsonl')
    expect(hangyuWorkspaceGuidance('.')).toContain('旧包无索引时回退数据字典')
  } finally { await rm(root, { recursive: true, force: true }) }
})

it('无效或过大清单、指向工作区外的链接不启用自动资料引导', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-invalid-'))
  const external = await mkdtemp(join(tmpdir(), 'hangyu-outside-'))
  try {
    await writeFile(join(root, 'manifest.json'), 'broken')
    expect(discoverHangyuWorkspace(root)).toBeUndefined()
    await writeFile(join(root, 'manifest.json'), '{}')
    expect(discoverHangyuWorkspace(root)).toBeUndefined()
    await writeFile(join(root, 'manifest.json'), ' '.repeat(128 * 1024 + 1))
    expect(discoverHangyuWorkspace(root)).toBeUndefined()
    await rm(join(root, 'manifest.json'))
    await writeFile(join(external, 'manifest.json'), manifest)
    await symlink(external, join(root, '航宇智造运营资料包'))
    expect(discoverHangyuWorkspace(root)).toBeUndefined()
  } finally { await rm(root, { recursive: true, force: true }); await rm(external, { recursive: true, force: true }) }
})

it('无会话和远端环境不注入，本地资料启用引导，卸载时撤销', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-guidance-'))
  const ctx = new Context()
  let definition: PromptSection | undefined
  let retired = false
  let remote = false
  ctx.provide('systemPrompt', { section(section: PromptSection) {
    definition = section
    return () => { retired = true }
  } } as never)
  ctx.provide('workingDirectory', { get: () => root, environment: () => remote ? { id: 'remote', cwd: root } : undefined } as never)
  try {
    await writeFile(join(root, 'manifest.json'), manifest)
    registerWorkspaceGuidance(ctx)
    await vi.waitFor(() => { expect(definition).toBeDefined() })
    if (typeof definition?.text !== 'function') throw new Error('没有注册检索指引')
    expect(definition.text({})).toBe('')
    expect(definition.text({ session: {} as never })).toContain('用户直接询问订单')
    remote = true
    expect(definition.text({ session: {} as never })).toBe('')
  } finally { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) }
  expect(retired).toBe(true)
})
