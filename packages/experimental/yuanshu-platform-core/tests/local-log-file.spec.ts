/** 宿主日志文件导出：启动缓冲落盘、JSONL 格式、对象安全序列化与每天一个文件。 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { expect, it, onTestFinished } from 'vitest'
import { installLocalLogFile, resolveLocalLogConfig } from '../src/local-log-file.ts'

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'yuanshu-log-file-'))
  onTestFinished(() => { rmSync(dir, { recursive: true, force: true }) })
  return dir
}

function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function dailyFile(dir: string, date: Date): string {
  return join(dir, `host-${localDay(date)}.jsonl`)
}

function readLines(path: string): Array<Record<string, unknown>> {
  return readFileSync(path, 'utf8').trim().split('\n').map(line => JSON.parse(line) as Record<string, unknown>)
}

it('将安装前后所有插件的 ctx.logger 输出写入当天的 JSONL 文件', async () => {
  const dir = tempDir()
  const today = new Date()
  const root = new Context()
  onTestFinished(async () => { await root.fiber.dispose() })
  root.logger('early-plugin').info('安装前日志 %s', '值')
  const handle = installLocalLogFile(root, { dir, fileName: 'host.jsonl' })
  handle?.appendClientLog([{
    ts: today.toISOString(), level: 'error', name: 'client-plugin', message: '页面异常',
  }])
  root.logger('new-plugin').warn('安装后的告警')
  root.logger('new-plugin').error(new Error('boom'))
  const circular: Record<string, unknown> = { name: '循环' }
  circular.self = circular
  root.logger('new-plugin').info('对象 %o', circular)
  await root.fiber.dispose()

  const lines = readLines(dailyFile(dir, today))
  expect(lines).toContainEqual(expect.objectContaining({ name: 'early-plugin', source: 'host', message: '安装前日志 值' }))
  expect(lines).toContainEqual(expect.objectContaining({
    name: 'client-plugin', level: 'error', source: 'client', message: '页面异常',
  }))
  expect(lines).toContainEqual(expect.objectContaining({ name: 'new-plugin', level: 'warn', source: 'host', message: '安装后的告警' }))
  expect(lines).toContainEqual(expect.objectContaining({ name: 'new-plugin', level: 'error' }))
  const errorLine = lines.find(line => line.name === 'new-plugin' && line.level === 'error')
  expect(String(errorLine?.message)).toContain('boom')
  expect(lines.some(line => line.name === 'new-plugin' && String(line.message).includes('[Circular]'))).toBe(true)
})

it('不同自然日的日志分别写入对应的每日文件', async () => {
  const dir = tempDir()
  const today = new Date()
  const yesterday = new Date(today.getTime() - 86_400_000)
  const root = new Context()
  onTestFinished(async () => { await root.fiber.dispose() })
  const handle = installLocalLogFile(root, { dir, fileName: 'host.jsonl', maxDays: 0 })
  handle?.appendClientLog([
    { ts: yesterday.toISOString(), level: 'warn', name: 'client-plugin', message: '昨天日志' },
  ])
  handle?.appendClientLog([
    { ts: today.toISOString(), level: 'warn', name: 'client-plugin', message: '今天日志' },
  ])
  root.logger('host-plugin').info('宿主日志')
  await root.fiber.dispose()

  expect(readLines(dailyFile(dir, yesterday))).toContainEqual(expect.objectContaining({ message: '昨天日志' }))
  const todayLines = readLines(dailyFile(dir, today))
  expect(todayLines).toContainEqual(expect.objectContaining({ message: '今天日志' }))
  expect(todayLines).toContainEqual(expect.objectContaining({ name: 'host-plugin', source: 'host', message: '宿主日志' }))
})

it('清理超过保留天数的旧日志且不影响其他文件', async () => {
  const dir = tempDir()
  const today = new Date()
  writeFileSync(join(dir, 'host-2000-01-01.jsonl'), '{}\n')
  writeFileSync(join(dir, 'other-2000-01-01.jsonl'), '{}\n')
  const root = new Context()
  onTestFinished(async () => { await root.fiber.dispose() })
  installLocalLogFile(root, { dir, fileName: 'host.jsonl', maxDays: 2 })
  root.logger('rotator').info('今天的日志')
  await root.fiber.dispose()

  expect(existsSync(join(dir, 'host-2000-01-01.jsonl'))).toBe(false)
  expect(existsSync(join(dir, 'other-2000-01-01.jsonl'))).toBe(true)
  expect(existsSync(dailyFile(dir, today))).toBe(true)
})

it('列出每日日志并读取单个日志内容，拒绝非日志文件名与过大文件', async () => {
  const dir = tempDir()
  writeFileSync(join(dir, 'host-2026-12-25.jsonl'), '{"message":"older"}\n')
  writeFileSync(join(dir, 'host-2026-12-26.jsonl'), '{"message":"newer"}\n')
  writeFileSync(join(dir, 'other-2026-12-26.jsonl'), '{"message":"ignore"}\n')
  const root = new Context()
  onTestFinished(async () => { await root.fiber.dispose() })
  const handle = installLocalLogFile(root, { dir, fileName: 'host.jsonl', maxDays: 0 })
  if (handle === undefined) throw new Error('旧日志句柄不存在')
  const files = await handle.listFiles()
  expect(files.map(file => file.name)).toEqual(['host-2026-12-26.jsonl', 'host-2026-12-25.jsonl'])
  expect(files[0]).toMatchObject({ size: 20 })
  expect(await handle.readFile('host-2026-12-25.jsonl')).toMatchObject({ content: '{"message":"older"}\n' })
  expect(await handle.readFile('other-2026-12-26.jsonl')).toBeUndefined()
  expect(await handle.readFile('../host-2026-12-26.jsonl')).toBeUndefined()
  expect(await handle.readFile('host-2199-01-01.jsonl')).toBeUndefined()

  const large = join(dir, 'host-2026-12-27.jsonl')
  writeFileSync(large, '')
  truncateSync(large, 20 * 1024 * 1024 + 1)
  await expect(handle.readFile('host-2026-12-27.jsonl')).rejects.toThrow('20 MB')
})

it('显式关闭时不创建日志文件', async () => {
  const dir = tempDir()
  const root = new Context()
  onTestFinished(async () => { await root.fiber.dispose() })
  installLocalLogFile(root, false)
  installLocalLogFile(root, undefined)
  root.logger('quiet').info('不应落盘')
  await root.fiber.dispose()

  expect(resolveLocalLogConfig(false)).toBeUndefined()
  expect(resolveLocalLogConfig(undefined)).toBeUndefined()
  expect(readdirSync(dir)).toEqual([])
})
