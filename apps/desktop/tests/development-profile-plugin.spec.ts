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
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    dependencies: Record<string, string>
    dsh?: { profile?: { bundles?: string[] } }
  }
  expect(manifest.dependencies['@deepseek-ai/dsh-yuanshu-hangyu']).toMatch(/^link:/u)
  expect(manifest.dsh?.profile?.bundles).not.toContain('@deepseek-ai/dsh-yuanshu-hangyu')
  manifest.dependencies.custom = '1.0.0'
  writeFileSync(manifestPath, `${JSON.stringify(manifest)}\n`)
  ensureDevelopmentProfilePlugin(profile, '@deepseek-ai/dsh-yuanshu-hangyu', source)
  expect(JSON.parse(readFileSync(manifestPath, 'utf8'))).toMatchObject({ dependencies: { custom: '1.0.0' } })
})

it('只有声明组合包的插件加入 bundles，并移除误列为组合包的普通插件', () => {
  const root = mkdtempSync(join(tmpdir(), 'hangyu-profile-'))
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  const profile = join(root, 'profile')
  const bundle = join(root, 'bundle')
  const plugin = join(root, 'plugin')
  mkdirSync(bundle)
  mkdirSync(plugin)
  writeFileSync(join(bundle, 'package.json'), JSON.stringify({
    name: '@deepseek-ai/dsh-yuanshu-doclib',
    dsh: { bundle: { patch: './dsh/cordis.patch.yml' } },
  }))
  writeFileSync(join(plugin, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh-yuanshu-login-server' }))
  ensureDevelopmentProfilePlugin(profile, '@deepseek-ai/dsh-yuanshu-doclib', bundle)
  ensureDevelopmentProfilePlugin(profile, '@deepseek-ai/dsh-yuanshu-login-server', plugin)
  const manifestPath = join(profile, 'package.json')
  const read = () => JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    dependencies: Record<string, string>
    dsh?: { profile?: { bundles?: string[] } }
  }
  expect(read().dsh?.profile?.bundles).toContain('@deepseek-ai/dsh-yuanshu-doclib')
  expect(read().dsh?.profile?.bundles).not.toContain('@deepseek-ai/dsh-yuanshu-login-server')
  const stale = read()
  stale.dsh?.profile?.bundles?.push('@deepseek-ai/dsh-yuanshu-login-server')
  writeFileSync(manifestPath, `${JSON.stringify(stale)}\n`)
  ensureDevelopmentProfilePlugin(profile, '@deepseek-ai/dsh-yuanshu-login-server', plugin)
  expect(read().dsh?.profile?.bundles).not.toContain('@deepseek-ai/dsh-yuanshu-login-server')
  expect(read().dependencies['@deepseek-ai/dsh-yuanshu-login-server']).toMatch(/^link:/u)
})
