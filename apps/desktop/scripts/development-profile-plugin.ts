/** 为开发版桌面配置补齐随工作区提供的插件链接，不修改已安装的其他插件。 */
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { createPluginProfile } from '../src/project-manager.ts'

/** 将一个默认插件链接到当前开发配置，让已有配置更新包清单后也能加载插件。 */
export function ensureDevelopmentProfilePlugin(profileDir: string, name: string, sourceDir: string): void {
  createPluginProfile(profileDir)
  const manifestPath = join(profileDir, 'package.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    dependencies?: Record<string, string>
    dsh?: { profile?: { bundles?: string[] } }
  }
  const destination = join(profileDir, 'node_modules', ...name.split('/'))
  manifest.dependencies ??= {}
  if (!existsSync(destination) && !existsSync(join(sourceDir, 'package.json'))) {
    throw new Error(`desktop development: bundled plugin ${name} is missing from ${sourceDir}`)
  }
  let changed = false
  if (!existsSync(destination)) {
    mkdirSync(dirname(destination), { recursive: true })
    symlinkSync(sourceDir, destination, process.platform === 'win32' ? 'junction' : 'dir')
    changed = true
  }
  if (manifest.dependencies[name] === undefined) {
    manifest.dependencies[name] = `link:${relative(profileDir, sourceDir)}`
    changed = true
  }
  manifest.dsh ??= {}
  manifest.dsh.profile ??= {}
  manifest.dsh.profile.bundles ??= []
  if (!manifest.dsh.profile.bundles.includes(name)) {
    manifest.dsh.profile.bundles.push(name)
    changed = true
  }
  if (changed) writeFileSync(manifestPath, `${JSON.stringify(manifest, undefined, 2)}\n`)
}
