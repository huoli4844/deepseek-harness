/** 新建表单权限校验状态写入 DSH_HOME，可在进程重启后读取。 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { readCreatePermissionMode, writeCreatePermissionMode } from '../src/create-permission-mode.ts'

const previous = process.env.DSH_HOME
let folder: string | undefined
afterEach(async () => {
  if (previous === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = previous
  if (folder) await rm(folder, { recursive: true, force: true })
  folder = undefined
})

it('保存状态到工作台持久目录', async () => {
  folder = await mkdtemp(join(tmpdir(), 'dsh-mode-'))
  process.env.DSH_HOME = folder
  await writeCreatePermissionMode('bypass')
  expect(await readCreatePermissionMode()).toBe('bypass')
  const path = join(folder, 'yuanshu-workbench', 'settings', 'create-permission-mode.json')
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ mode: 'bypass' })
})
