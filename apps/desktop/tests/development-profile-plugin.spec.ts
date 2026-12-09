/** 验证现有桌面配置能自动补上新默认插件，且重复启动不会覆盖其他依赖。 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { ensureDevelopmentProfilePlugin } from '../scripts/development-profile-plugin.ts'

it('补齐默认插件链接并保留已有配置', () => {
  const root = mkdtempSync(join(tmpdir(), 'hangyu-profile-'))
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  const profile = join(root, 'profile')
  const source = join(root, 'hangyu')
  mkdirSync(source)
  writeFileSync(join(source, 'package.json'), '{"name":"@deepseek-ai/dsh-yuanshu-hangyu"}\n')
  ensureDevelopmentProfilePlugin(profile, '@deepseek-ai/dsh-yuanshu-hangyu', source)
  expect(realpathSync(join(profile, 'node_modules/@deepseek-ai/dsh-yuanshu-hangyu'))).toBe(realpathSync(source))
  const manifestPath = join(profile, 'package.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { dependencies: Record<string, string> }
  expect(manifest.dependencies['@deepseek-ai/dsh-yuanshu-hangyu']).toMatch(/^link:/u)
  manifest.dependencies.custom = '1.0.0'
  writeFileSync(manifestPath, `${JSON.stringify(manifest)}\n`)
  ensureDevelopmentProfilePlugin(profile, '@deepseek-ai/dsh-yuanshu-hangyu', source)
  expect(JSON.parse(readFileSync(manifestPath, 'utf8'))).toMatchObject({ dependencies: { custom: '1.0.0' } })
})
