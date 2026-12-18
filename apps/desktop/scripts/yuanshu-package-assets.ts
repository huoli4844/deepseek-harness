/** 元枢发行包资源检查：阻止缺少业务代码或技能正文的包进入安装器，不执行包代码。 */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

function needsClientEntry(manifest: Readonly<Record<string, unknown>> | undefined): boolean {
  if (manifest === undefined) return true
  const dsh = manifest.dsh
  if (typeof dsh === 'object' && dsh !== null && 'client' in dsh) return true
  const exportsField = manifest.exports
  return typeof exportsField === 'object' && exportsField !== null && './client' in exportsField
}

/**
 * 校验业务包的宿主、按需客户端、配置和工作台全部随包技能。
 * @param name - 包名。
 * @param files - 压缩包内文件路径。
 * @param repository - 仓库根目录。
 * @param manifest - 打包清单；缺省时按需要客户端入口处理。
 */
export function assertYuanshuPackageAssets(
  name: string,
  files: readonly string[],
  repository: string,
  manifest?: Readonly<Record<string, unknown>>,
): void {
  const required = ['lib/index.js', ...needsClientEntry(manifest) ? ['lib/client.js'] : [], 'dsh/cordis.patch.yml']
  if (name === '@deepseek-ai/dsh-yuanshu-platform-core') {
    const root = join(repository, 'packages/experimental/yuanshu-platform-core/skills')
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (entry.isDirectory() && existsSync(join(root, entry.name, 'SKILL.md'))) {
        required.push(`skills/${entry.name}/SKILL.md`)
      }
    }
  }
  if (name === '@deepseek-ai/dsh-yuanshu-hangyu') {
    required.push(
      'demo/brain/index.html',
      ...['index.html', 'hifi.css', 'cost.css', 'hifi.js', 'cost-engine.js', 'qa-engine.js', 'cost-app.js', 'live-data.js']
        .map(file => `demo/cost/${file}`),
      ...['index.html', 'hifi.css', 'hifi.js', 'app.js', 'live-data.js', 'order-detail.js', 'order-list.js', 'equipment-detail.js']
        .map(file => `demo/manufacturing/${file}`),
    )
  }
  const available = new Set(files)
  const missing = required.filter(file => !available.has(`package/${file}`))
  if (missing.length > 0) throw new Error(`desktop package set: ${name} omits YuanShu assets: ${missing.join(', ')}`)
}
