/** 元枢发行包资源检查：阻止缺少业务代码或技能正文的包进入安装器，不执行包代码。 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** 判断业务包清单是否声明了 `dsh.client` 客户端入口；宿主专用包不需要 `lib/client.js`。 */
function declaresClientEntry(name: string, repository: string): boolean {
  for (const group of ['experimental', 'yuanshu']) {
    const root = join(repository, 'packages', group)
    if (!existsSync(root)) continue
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const manifest = join(root, entry.name, 'package.json')
      if (!existsSync(manifest)) continue
      const parsed = JSON.parse(readFileSync(manifest, 'utf8')) as { name?: unknown; dsh?: { client?: unknown } }
      if (parsed.name === name) return parsed.dsh?.client !== undefined && parsed.dsh.client !== null
    }
  }
  return true
}

/** 校验业务包的宿主、客户端、配置和工作台全部随包技能。 */
export function assertYuanshuPackageAssets(name: string, files: readonly string[], repository: string): void {
  const required = ['lib/index.js', 'dsh/cordis.patch.yml']
  if (declaresClientEntry(name, repository)) required.push('lib/client.js')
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
