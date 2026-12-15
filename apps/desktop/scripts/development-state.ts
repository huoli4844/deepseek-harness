/** 为当前桌面工作区选择独立的数据目录，不依赖共享 Harness 主目录。 */
import { existsSync, mkdirSync, readlinkSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** 当前桌面工作区的数据目录。 */
export interface DevelopmentState {
  readonly home: string
  readonly userData: string
}

function running(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM'
  }
}

/** macOS 和 Linux 上，浏览器运行时会把 SingletonLock 链接到 `<host>-<pid>`。 */
function profileInUse(userData: string): boolean {
  let target: string
  try {
    target = readlinkSync(join(userData, 'SingletonLock'))
  } catch (error) {
    // 缺少锁文件或锁文件不是链接时，无法通过此标记确认有运行中的浏览器。
    if (error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'EINVAL')) return false
    throw error
  }
  const pid = /-(\d+)$/.exec(target)?.[1]
  return pid !== undefined && running(Number(pid))
}

/**
 * 解析当前仓库专属的桌面开发数据目录。旧目录只在同一仓库内迁入 `.desktop-dev`，不会与 `~/.dsh` 合并；
 * 开发启动忽略继承的 `DSH_HOME`，避免不同工作区共用 Harness 配置。`DSH_DESKTOP_USER_DATA_DIR` 仍可单独指定浏览器数据目录。
 * @param appRoot - Desktop 应用目录。
 * @param environment - 启动环境及可选浏览器数据目录。
 * @returns 当前仓库专属的 Harness home 和 Electron user-data 目录。
 */
export function prepareDevelopmentState(
  appRoot: string,
  environment: NodeJS.ProcessEnv = process.env,
): DevelopmentState {
  const legacyRoot = join(appRoot, '.desktop-build', 'development')
  const select = (override: string | undefined, name: string): string => {
    if (override !== undefined) return resolve(override)
    const path = join(appRoot, '.desktop-dev', name)
    const legacy = join(legacyRoot, name)
    if (!existsSync(path) && existsSync(legacy)) {
      // POSIX 重命名正在写入的目录会拆分同一实例的数据。
      if (profileInUse(join(legacyRoot, 'electron-user-data'))) {
        throw new Error(`desktop development: a running Harness Dev still uses ${legacyRoot}; quit it and retry`)
      }
      try {
        mkdirSync(join(appRoot, '.desktop-dev'), { recursive: true })
        renameSync(legacy, path)
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        throw new Error(`desktop development: cannot move ${legacy} to ${path}: ${reason}`, { cause: error })
      }
      console.log(`desktop development: moved ${legacy} to ${path}`)
    }
    return path
  }
  const home = select(undefined, 'home')
  const userData = select(environment.DSH_DESKTOP_USER_DATA_DIR, 'electron-user-data')
  return { home, userData }
}
