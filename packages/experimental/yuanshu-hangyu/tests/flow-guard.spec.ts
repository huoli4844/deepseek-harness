/** 本体关闭时的工具访问拦截验证：覆盖文件、搜索、终端、补丁与符号链接，不访问真实工作区。 */
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { expect, it, vi } from 'vitest'
import type { ToolGuard } from '@deepseek-ai/dsh-tools'
import { FlowFilesToggle } from '../src/flow-files.ts'
import { registerFlowFilesGuard } from '../src/flow-guard.ts'

const manifest = JSON.stringify({ kind: 'prototype-snapshot', primaryScenario: 'brain-four-factories-2026-12-07' })

async function setupGuard(withPack = true) {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-flow-guard-'))
  if (withPack) {
    await writeFile(join(root, 'manifest.json'), manifest)
    await mkdir(join(root, '本体文件夹'))
    await writeFile(join(root, '本体文件夹', '工序.md'), '工序一：来料检验。')
    await mkdir(join(root, 'data'))
    await writeFile(join(root, 'data', 'orders.json'), '{}')
  }
  const ctx = new Context()
  let guard: ToolGuard | undefined
  ctx.provide('tools', { guard(fn: ToolGuard) {
    guard = fn
    return () => { guard = undefined }
  } } as never)
  ctx.provide('workingDirectory', { get: () => root, host: () => undefined } as never)
  const toggle = new FlowFilesToggle(join(root, 'flow-files.json'))
  registerFlowFilesGuard(ctx, toggle)
  await vi.waitFor(() => { expect(guard).toBeDefined() })
  const run = (name: string, args: unknown): string | undefined => {
    const denial = guard!({ name, arguments: args, agent: { session: {} } } as never)
    return typeof denial === 'string' ? denial : denial?.reason
  }
  return { root, ctx, toggle, run }
}

it('关闭时拦截本体目录的文件、搜索、终端与补丁访问，打开后全部放行', async () => {
  const { root, ctx, toggle, run } = await setupGuard()
  try {
    const inside = join(root, '本体文件夹', '工序.md')
    expect(run('read', { file_path: inside })).toContain('本体检索已关闭')
    expect(run('read', { file_path: '本体文件夹/工序.md' })).toContain('本体检索已关闭')
    expect(run('read', { file_path: 'data/../本体文件夹/工序.md' })).toContain('本体检索已关闭')
    expect(run('write', { file_path: inside, content: '' })).toContain('本体检索已关闭')
    expect(run('str_replace_editor', { command: 'view', path: inside })).toContain('本体检索已关闭')
    expect(run('read', { file_path: 'data/orders.json' })).toBeUndefined()
    expect(run('present', { files: [{ path: inside }] })).toContain('本体检索已关闭')
    expect(run('present', { files: [{ path: 'data/orders.json' }] })).toBeUndefined()
    expect(run('grep', { pattern: '工序', path: '本体文件夹' })).toContain('本体检索已关闭')
    expect(run('grep', { pattern: '工序' })).toContain('本体检索已关闭')
    expect(run('glob', { pattern: '**/*.json', path: '.' })).toContain('本体检索已关闭')
    expect(run('glob', { pattern: '**/*.json', path: 'data' })).toBeUndefined()
    expect(run('glob', { pattern: 'orders.json', path: 'data/orders.json' })).toBeUndefined()
    expect(run('bash', { command: 'cat 本体文件夹/工序.md' })).toContain('本体检索已关闭')
    expect(run('bash', { command: 'ls', workdir: '本体文件夹' })).toContain('本体检索已关闭')
    expect(run('bash', { command: 'ls data' })).toBeUndefined()
    expect(run('apply_patch', { input: '*** Begin Patch\n*** Update File: 本体文件夹/工序.md\n@@\n-旧\n+新\n*** End Patch' }))
      .toContain('本体检索已关闭')
    expect(run('apply_patch', { input: '*** Begin Patch\n*** Update File: data/orders.json\n@@\n-{}\n+{}\n*** End Patch' }))
      .toBeUndefined()
    await toggle.set(true)
    expect(run('read', { file_path: inside })).toBeUndefined()
    expect(run('grep', { pattern: '工序' })).toBeUndefined()
    expect(run('bash', { command: 'cat 本体文件夹/工序.md' })).toBeUndefined()
  } finally { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) }
})

it('符号链接指向本体目录时仍按真实路径拦截', async () => {
  const { root, ctx, run } = await setupGuard()
  try {
    await symlink(join(root, '本体文件夹'), join(root, 'link'))
    expect(run('read', { file_path: 'link/工序.md' })).toContain('本体检索已关闭')
    expect(run('glob', { pattern: '**/*', path: 'link' })).toContain('本体检索已关闭')
    expect(run('bash', { command: 'ls link' })).toBeUndefined()
    expect(run('read', { file_path: 'link/缺失.md' })).toContain('本体检索已关闭')
  } finally { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) }
})

it('没有资料包的普通工作区不受拦截', async () => {
  const { root, ctx, run } = await setupGuard(false)
  try {
    await mkdir(join(root, '本体文件夹'))
    await writeFile(join(root, '本体文件夹', '工序.md'), '工序一')
    expect(run('read', { file_path: '本体文件夹/工序.md' })).toBeUndefined()
  } finally { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) }
})
