/** OEM 品牌缓存回归；使用临时文件模拟后台成功回执，不访问实际服务。 */
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { cacheOemIcon, cacheOemSystemName, readCachedOemIcon, readCachedOemSystemName } from '../src/oem-brand-cache.ts'

async function directory() {
  const path = await mkdtemp(join(tmpdir(), 'oem-cache-'))
  onTestFinished(() => rm(path, { recursive: true, force: true }))
  return path
}

it('缓存最新名称并保留最后一次有效配置，不留下临时文件', async () => {
  const path = await directory()
  expect(await readCachedOemSystemName(path)).toBeUndefined()
  await cacheOemSystemName(' 原系统 ', path)
  await cacheOemSystemName('新系统', path)
  await cacheOemSystemName('', path)
  expect(await readCachedOemSystemName(path)).toBe('新系统')
  expect(await readdir(path)).toEqual(['system-name.txt'])
})

it('缓存有效 Logo，无效内容和超大图片不覆盖已有缓存', async () => {
  const path = await directory()
  const bytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="M0 0L16 16"/></svg>')
  expect(await cacheOemIcon(bytes, 'image/svg+xml', path)).toBe(true)
  for (const [data, type] of [[Buffer.from('错误页'), 'image/png'], [Buffer.alloc(8 * 1024 * 1024 + 1), 'image/png'],
    [Buffer.from('<svg><script>alert(1)</script></svg>'), 'image/svg+xml'], [bytes, 'text/html']] as const) {
    expect(await cacheOemIcon(data, type, path)).toBe(false)
  }
  expect(await readCachedOemIcon(path)).toEqual({ bytes, contentType: 'image/svg+xml' })
  await writeFile(join(path, 'icon-mime.txt'), 'text/html')
  expect(await readCachedOemIcon(path)).toBeUndefined()
})
