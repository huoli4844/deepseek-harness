/** 本机插件打包的目录过滤、大小限制与错误状态。 */
import { afterEach, beforeEach, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { LocalPluginPackageError, packageBundleDirectory, packageInstalledPlugin } from '../src/local-plugin-package.ts'

let root: string

beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'dsh-local-plugin-')) })
afterEach(async () => { await rm(root, { recursive: true, force: true }) })

it('打包插件目录并跳过依赖目录', async () => {
  await writeFile(join(root, 'package.json'), JSON.stringify({ name: '@scope/local-report', version: '1.2.0' }))
  await mkdir(join(root, 'lib'))
  await writeFile(join(root, 'lib', 'index.js'), 'export const plugin = true\n')
  await mkdir(join(root, 'node_modules', 'dep'), { recursive: true })
  await writeFile(join(root, 'node_modules', 'dep', 'index.js'), 'ignored')
  const { filename, archive } = await packageBundleDirectory(root, '@scope/local-report')
  expect(filename).toBe('local-report.zip')
  const files = unzipSync(archive)
  expect(Object.keys(files).sort()).toEqual(['lib/index.js', 'package.json'])
  expect(strFromU8(files['lib/index.js']!)).toBe('export const plugin = true\n')
})

it('拒绝不存在的插件目录与空目录', async () => {
  await expect(packageBundleDirectory(join(root, 'missing'), 'local-report'))
    .rejects.toMatchObject({ status: 404, message: '本机没有找到该插件包目录' })
  await expect(packageBundleDirectory(root, 'local-report'))
    .rejects.toMatchObject({ status: 400, message: '插件包目录为空' })
})

it('拒绝非法插件包名并解析不到未安装插件', async () => {
  await expect(packageInstalledPlugin({ dir: root, installAnchor: join(root, 'package.json') }, 'BAD NAME'))
    .rejects.toThrow(LocalPluginPackageError)
  await expect(packageInstalledPlugin({ dir: root, installAnchor: join(root, 'package.json') }, 'missing-plugin'))
    .rejects.toMatchObject({ status: 404, message: '本机没有找到该插件包' })
})
