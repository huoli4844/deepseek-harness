/** 智慧脑随包资源检查；核对HTML和菜单引用都能通过宿主白名单访问，不启动应用或访问后台。 */
import { access, readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'

it('智慧脑HTML和动态菜单使用的本地资源全部注册到插件宿主', async () => {
  const root = new URL('../', import.meta.url)
  const html = await readFile(new URL('demo/brain/index.html', root), 'utf8')
  const source = await readFile(new URL('src/index.ts', root), 'utf8')
  const references = [...html.matchAll(/(?:src|href)="([^"#]+)"/gu)]
    .map(match => match[1]!.split('?')[0]!)
    .filter(path => !path.startsWith('http') && !path.startsWith('data:'))
  for (const match of html.matchAll(/data-brain-view="([^"]+)"/gu)) references.push(`assets/nav-${match[1]}.svg`)
  for (const reference of new Set(references)) {
    expect(source, `宿主缺少资源注册：${reference}`).toContain(`'/brain/${reference}':`)
    await access(new URL(`demo/brain/${reference}`, root))
  }
})
