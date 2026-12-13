/** 岗位插件退役迁移验证；只改临时 profile，保留其他插件及连接配置。 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { migrateRetiredWorkbench } from '../src/retired-workbench.ts'

it('旧插件和补丁迁为基础服务，保留云端连接与其他插件，重复运行不改内容', () => {
  const root = mkdtempSync(join(tmpdir(), 'retired-workbench-'))
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  const path = join(root, 'package.json'), patch = join(root, 'cordis.patch.yml')
  writeFileSync(path, JSON.stringify({ dependencies: {
    '@deepseek-ai/dsh-yuanshu-workbench': 'link:../../packages/experimental/yuanshu-workbench', custom: '1.0.0',
  }, dsh: { profile: { bundles: ['custom', '@deepseek-ai/dsh-yuanshu-workbench'] } } }))
  writeFileSync(patch, "- id: yuanshu-workbench\n  name: '@deepseek-ai/dsh-yuanshu-workbench'\n  config:\n    data:\n      apiUrl: https://backend.test\n")
  migrateRetiredWorkbench(root)
  const manifest: unknown = JSON.parse(readFileSync(path, 'utf8'))
  expect(manifest).toEqual({ dependencies: {
    '@deepseek-ai/dsh-yuanshu-platform-core': 'link:../../packages/experimental/yuanshu-platform-core', custom: '1.0.0',
  }, dsh: { profile: { bundles: ['custom', '@deepseek-ai/dsh-yuanshu-platform-core'] } } })
  expect(readFileSync(patch, 'utf8')).toContain('id: yuanshu-platform-core')
  expect(readFileSync(patch, 'utf8')).toContain('apiUrl: https://backend.test')
  const before = readFileSync(path, 'utf8'), patchBefore = readFileSync(patch, 'utf8')
  migrateRetiredWorkbench(root)
  expect(readFileSync(path, 'utf8')).toBe(before)
  expect(readFileSync(patch, 'utf8')).toBe(patchBefore)
})
