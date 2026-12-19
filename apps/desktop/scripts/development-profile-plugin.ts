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
  const sourceManifestPath = join(sourceDir, 'package.json')
  manifest.dependencies ??= {}
  if (!existsSync(sourceManifestPath)) {
    throw new Error(`desktop development: bundled plugin ${name} is missing from ${sourceDir}`)
  }
  const sourceManifest = JSON.parse(readFileSync(sourceManifestPath, 'utf8')) as { dsh?: { bundle?: unknown } }
  const declaresBundle = sourceManifest.dsh?.bundle !== undefined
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
  const bundles = manifest.dsh.profile.bundles
  if (declaresBundle) {
    if (!bundles.includes(name)) {
      bundles.push(name)
      changed = true
    }
  } else {
    // 普通插件由所属组合包的 patch 挂载；留在 bundles 里会被插件管理误判为缺少组合包。
    const index = bundles.indexOf(name)
    if (index >= 0) {
      bundles.splice(index, 1)
      changed = true
    }
  }
  if (changed) writeFileSync(manifestPath, `${JSON.stringify(manifest, undefined, 2)}\n`)
}
