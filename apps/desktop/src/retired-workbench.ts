/** 旧岗位工作台配置迁移；保留员工配置与授权，仅替换已退役的包和注册标识。 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const retired = '@deepseek-ai/dsh-yuanshu-workbench'
const replacement = '@deepseek-ai/dsh-yuanshu-platform-core'
interface Manifest {
  dependencies?: Record<string, string>
  dsh?: { profile?: { bundles?: string[] } }
}

/** 启动前更新旧 profile；重复执行不重写文件，不覆盖新基础包的显式配置。 */
export function migrateRetiredWorkbench(directory: string): void {
  const path = join(directory, 'package.json')
  if (existsSync(path)) {
    const raw = readFileSync(path, 'utf8')
    const manifest = JSON.parse(raw) as Manifest
    const dependencies = manifest.dependencies
    const previous = dependencies?.[retired]
    if (dependencies && previous !== undefined) {
      dependencies[replacement] ??= previous.replace('experimental/yuanshu-workbench', 'experimental/yuanshu-platform-core')
      delete dependencies['@deepseek-ai/dsh-yuanshu-workbench']
    }
    const profile = manifest.dsh?.profile
    const hadRetiredBundle = profile?.bundles?.includes(retired) === true
    if (profile?.bundles) profile.bundles = [...new Set(profile.bundles.map(name => name === retired ? replacement : name))]
    const changed = previous !== undefined || hadRetiredBundle
    if (changed) writeFileSync(path, `${JSON.stringify(manifest, undefined, 2)}\n`, { mode: 0o600 })
  }
  for (const file of ['cordis.yml', 'cordis.patch.yml']) {
    const target = join(directory, file)
    if (!existsSync(target)) continue
    const raw = readFileSync(target, 'utf8')
    const next = raw.replaceAll(retired, replacement)
      .replace(/(\bid:\s*['"]?)yuanshu-workbench(['"]?\s*(?:#.*)?$)/gmu, '$1yuanshu-platform-core$2')
    if (next !== raw) writeFileSync(target, next, { mode: 0o600 })
  }
}
