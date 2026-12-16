/** 流程索引开关与目录注入验证：持久化、受限读取和提示节绑定，不访问真实工作区。 */
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { expect, it, vi } from 'vitest'
import type { PromptSection } from '@deepseek-ai/dsh-system-prompt'
import { flowFilesPrompt, FlowFilesToggle, registerFlowFilesSection } from '../src/flow-files.ts'

const manifest = JSON.stringify({ kind: 'prototype-snapshot', primaryScenario: 'brain-four-factories-2026-12-07' })

it('开关状态持久化并在重载后保留，损坏文件按关闭处理', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-flow-'))
  try {
    const file = join(root, 'flow-files.json')
    const first = new FlowFilesToggle(file)
    expect(first.current()).toBe(false)
    await first.load()
    await first.set(true)
    expect(first.current()).toBe(true)
    const second = new FlowFilesToggle(file)
    await second.load()
    expect(second.current()).toBe(true)
    await writeFile(file, 'broken')
    const broken = new FlowFilesToggle(file)
    await broken.load()
    expect(broken.current()).toBe(false)
  } finally { await rm(root, { recursive: true, force: true }) }
})

it('流程目录缺失或为空不注入，文本文件全量注入，二进制与超限内容按界处理', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-flow-folder-'))
  try {
    expect(flowFilesPrompt(root)).toBe('')
    const folder = join(root, '流程文件')
    await mkdir(folder)
    expect(flowFilesPrompt(root)).toBe('')
    await writeFile(join(folder, 'b-装配流程.md'), '装配流程：先核对工单，再确认物料。')
    await writeFile(join(folder, 'a-排产流程.txt'), '排产流程：按紧急度排序。')
    await writeFile(join(folder, '图示.png'), Buffer.from([0x89, 0x50, 0, 0x4e]))
    const prompt = flowFilesPrompt(root)
    expect(prompt).toContain('a-排产流程.txt')
    expect(prompt).toContain('排产流程：按紧急度排序。')
    expect(prompt).toContain('b-装配流程.md')
    expect(prompt).toContain('装配流程：先核对工单')
    expect(prompt).not.toContain('图示.png')
    await writeFile(join(folder, '长文.md'), 'x'.repeat(32 * 1024 + 10))
    const clipped = flowFilesPrompt(root)
    expect(clipped).toContain('长文.md')
    expect(clipped).toContain('（内容过长已截断）')
  } finally { await rm(root, { recursive: true, force: true }) }
})

it('开关开启且发现资料包时注入流程目录，关闭或无资料包时为空', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-flow-section-'))
  const ctx = new Context()
  const definitions: PromptSection[] = []
  ctx.provide('systemPrompt', { section(section: PromptSection) {
    definitions.push(section)
    return () => undefined
  } } as never)
  ctx.provide('workingDirectory', { get: () => root, host: () => undefined } as never)
  try {
    await writeFile(join(root, 'manifest.json'), manifest)
    await mkdir(join(root, '流程文件'))
    await writeFile(join(root, '流程文件', '工序.md'), '工序一：来料检验。')
    const toggle = new FlowFilesToggle(join(root, 'flow-files.json'))
    registerFlowFilesSection(ctx, toggle)
    await vi.waitFor(() => { expect(definitions.length).toBeGreaterThan(0) })
    const section = definitions[0]
    if (typeof section?.text !== 'function') throw new Error('没有注册流程文件提示节')
    expect(section.name).toBe('yuanshu-hangyu-flow-files')
    expect(section.text({ session: {} as never })).toBe('')
    await toggle.set(true)
    expect(section.text({ session: {} as never })).toContain('工序一：来料检验。')
    await toggle.set(false)
    expect(section.text({ session: {} as never })).toBe('')
  } finally { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) }
})
