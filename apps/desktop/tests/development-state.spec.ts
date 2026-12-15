/** 桌面开发状态始终留在当前仓库，并只迁移同一仓库中的旧目录。 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import { prepareDevelopmentState } from '../scripts/development-state.ts'

function fixture(): { root: string; sharedHome: string; localHome: string; userData: string } {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const root = mkdtempSync(join(tmpdir(), 'dsh-development-state-'))
  onTestFinished(() => {
    vi.restoreAllMocks()
    rmSync(root, { recursive: true, force: true })
  })
  return {
    root,
    sharedHome: join(root, 'shared-dsh-home'),
    localHome: join(root, '.desktop-dev', 'home'),
    userData: join(root, '.desktop-dev', 'electron-user-data'),
  }
}

function write(path: string, text: string): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
}

it('没有本地数据时仍选择当前仓库目录', () => {
  const { root, sharedHome, localHome, userData } = fixture()
  write(join(sharedHome, 'settings.json'), 'shared')

  expect(prepareDevelopmentState(root)).toEqual({ home: localHome, userData })
  expect(readFileSync(join(sharedHome, 'settings.json'), 'utf8')).toBe('shared')
  expect(existsSync(localHome)).toBe(false)
})

it('已有本地数据时不迁入共享 Harness 主目录', () => {
  const { root, sharedHome, localHome, userData } = fixture()
  write(join(sharedHome, 'settings.json'), 'shared')
  write(join(localHome, 'settings.json'), 'branch')

  expect(prepareDevelopmentState(root)).toEqual({ home: localHome, userData })
  expect(readFileSync(join(localHome, 'settings.json'), 'utf8')).toBe('branch')
  expect(readFileSync(join(sharedHome, 'settings.json'), 'utf8')).toBe('shared')
})

it('把旧开发目录迁入当前仓库的开发目录', () => {
  const { root, localHome, userData } = fixture()
  const legacy = join(root, '.desktop-build', 'development')
  write(join(legacy, 'home', 'session.jsonl'), 'branch session')
  mkdirSync(join(legacy, 'electron-user-data'))

  expect(prepareDevelopmentState(root)).toEqual({ home: localHome, userData })
  expect(readFileSync(join(localHome, 'session.jsonl'), 'utf8')).toBe('branch session')
  expect(existsSync(userData)).toBe(true)
  expect(existsSync(join(legacy, 'home'))).toBe(false)
})

it('忽略继承的 DSH_HOME，并保留独立的浏览器数据目录选项', () => {
  const { root, sharedHome, localHome } = fixture()
  write(join(localHome, 'settings.json'), 'branch')
  write(join(sharedHome, 'settings.json'), 'shared')
  const userData = join(root, 'custom-user-data')

  expect(prepareDevelopmentState(root, { DSH_HOME: sharedHome, DSH_DESKTOP_USER_DATA_DIR: userData }))
    .toEqual({ home: localHome, userData })
  expect(readFileSync(join(sharedHome, 'settings.json'), 'utf8')).toBe('shared')
  expect(readFileSync(join(localHome, 'settings.json'), 'utf8')).toBe('branch')
})

it.skipIf(process.platform === 'win32')('旧浏览器目录仍被使用时不迁移旧开发状态', () => {
  const { root, localHome, userData } = fixture()
  const legacy = join(root, '.desktop-build', 'development')
  write(join(legacy, 'home', 'settings.json'), 'branch')
  mkdirSync(join(legacy, 'electron-user-data'), { recursive: true })
  symlinkSync(`host-${String(process.pid)}`, join(legacy, 'electron-user-data', 'SingletonLock'))

  expect(() => prepareDevelopmentState(root)).toThrow('a running Harness Dev still uses')
  expect(readFileSync(join(legacy, 'home', 'settings.json'), 'utf8')).toBe('branch')
  expect(existsSync(localHome)).toBe(false)
  expect(existsSync(userData)).toBe(false)
})

it('自定义浏览器目录不会改变当前仓库的 Harness home', () => {
  const { root, localHome } = fixture()
  const userData = join(root, 'custom-user-data')

  expect(prepareDevelopmentState(root, { DSH_DESKTOP_USER_DATA_DIR: userData }))
    .toEqual({ home: localHome, userData })
})
