/** 流程索引开关与目录注入验证：持久化、受限读取和提示节绑定，不访问真实工作区。 */
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { expect, it, vi } from 'vitest'
import type { PromptSection } from '@deepseek-ai/dsh-system-prompt'
import { FlowFilesToggle, registerFlowFilesSection } from '../src/flow-files.ts'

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

it('开关开启且发现资料包时注入内置本体流程，关闭时改为禁止使用规则，无资料包时为空', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-flow-section-'))
  const ctx = new Context()
  const definitions: PromptSection[] = []
  ctx.provide('systemPrompt', { section(section: PromptSection) {
    definitions.push(section)
    return () => undefined
  } } as never)
  ctx.provide('workingDirectory', { get: () => root, host: () => undefined } as never)
  try {
    const toggle = new FlowFilesToggle(join(root, 'flow-files.json'))
    registerFlowFilesSection(ctx, toggle)
    await vi.waitFor(() => { expect(definitions.length).toBeGreaterThan(0) })
    const section = definitions[0]
    if (typeof section?.text !== 'function') throw new Error('没有注册本体检索提示节')
    expect(section.name).toBe('yuanshu-hangyu-flow-files')
    expect(section.text({ session: {} as never })).toBe('')
    await writeFile(join(root, 'manifest.json'), manifest)
    await mkdir(join(root, '本体文件夹'))
    await writeFile(join(root, '本体文件夹', '工序.md'), '工序一：来料检验。')
    expect(section.text({ session: {} as never })).toContain('本体检索已关闭')
    await toggle.set(true)
    const opened = section.text({ session: {} as never })
    expect(opened).toContain('插件内置')
    expect(opened).toContain('客户销售与订单履约 - 主流程')
    expect(opened).toContain('本体依据')
    expect(opened).not.toContain('工序一：来料检验。')
    await toggle.set(false)
    const closed = section.text({ session: {} as never })
    expect(closed).toContain('本体检索已关闭')
    expect(closed).toContain('本体文件夹')
    expect(closed).not.toContain('客户销售与订单履约 - 主流程')
    expect(closed).not.toContain('工序一：来料检验。')
  } finally { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) }
})
