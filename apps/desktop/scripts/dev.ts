/** Build and launch the unpackaged Electron shell against the current workspace. */

import { spawn, execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { DESKTOP_HOST_PROTOCOL_VERSION } from '../src/host-protocol.ts'
import type { DesktopRelease } from '../src/release.ts'
import { YUANSHU_DESKTOP_BUNDLES, YUANSHU_DESKTOP_EXTRA_BUNDLES } from '../src/yuanshu-product.ts'
import { developmentRuntimeDirectory, resolveDesktopBuildTarget } from './desktop-build-paths.mjs'
import { prepareDevelopmentProject } from './development-project.ts'
import { prepareDevelopmentApp } from './development-app.ts'
import { prepareDevelopmentElectron } from './development-electron.ts'
import { isFocusPatchSupported } from '../packaging/electron-focus-patch/patch.ts'
import { prepareDevelopmentState } from './development-state.ts'
import { ensureDevelopmentProfilePlugin } from './development-profile-plugin.ts'
import { nativeBuildEnvironment } from './native-package-builds.mjs'
import { preparePrimaryRuntime } from './prepare-primary-runtime.ts'

const APP_ROOT = resolve(import.meta.dirname, '..')
const REPOSITORY_ROOT = resolve(APP_ROOT, '..', '..')
const BUILD_ROOT = join(APP_ROOT, '.desktop-build')
const DEVELOPMENT_ROOT = join(BUILD_ROOT, 'development')

interface PackageManifest {
  readonly version?: string
}

function packageVersion(path: string, subject: string): string {
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as PackageManifest
  if (typeof manifest.version !== 'string') throw new Error(`desktop development: ${subject} has no version`)
  return manifest.version
}

/** 默认组合包在工作区中的源码目录；实验包的 npm 名称带 experimental- 前缀时回退到去掉前缀的目录。 */
function bundleSourceDirectory(name: string): string {
  const slug = name.slice('@deepseek-ai/dsh-'.length)
  const direct = join(REPOSITORY_ROOT, 'packages', 'experimental', slug)
  if (existsSync(join(direct, 'package.json'))) return direct
  const unprefixed = join(REPOSITORY_ROOT, 'packages', 'experimental', slug.replace(/^experimental-/u, ''))
  if (existsSync(join(unprefixed, 'package.json'))) return unprefixed
  throw new Error(`desktop development: bundle ${name} has no workspace directory`)
}

function debugPort(name: string, fallback: number): number {
  const value = process.env[name]
  if (value === undefined || value === '') return fallback
  const port = Number(value)
  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`desktop development: ${name} must be an integer from 1 through 65535`)
  }
  return port
}

async function run(command: string, args: readonly string[], cwd: string, environment = process.env): Promise<void> {
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn(command, args, { cwd, env: environment, stdio: 'inherit' })
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (code === 0) resolvePromise()
      else reject(new Error(`desktop development: ${args.join(' ')} exited with ${String(code ?? signal)}`))
    })
  })
}

async function runPackageScript(script: string, cwd: string): Promise<void> {
  const packageManager = process.env.npm_execpath
  if (packageManager === undefined || packageManager === '') {
    throw new Error('desktop development: invoke this launcher through pnpm run dev:desktop or start:desktop')
  }
  await run(process.execPath, [packageManager, 'run', script], cwd)
}

async function launchElectron(electron: string, arch: string): Promise<void> {
  const mainPort = debugPort('DSH_DESKTOP_MAIN_INSPECT_PORT', 9229)
  const rendererPort = debugPort('DSH_DESKTOP_RENDERER_DEBUG_PORT', 9222)
  const hostPort = debugPort('DSH_DESKTOP_HOST_INSPECT_PORT', 9230)
  const { home, userData } = prepareDevelopmentState(APP_ROOT)
  ensureDevelopmentProfilePlugin(join(home, 'profiles', 'desktop'), '@deepseek-ai/dsh-yuanshu-login-server',
    join(REPOSITORY_ROOT, 'packages', 'yuanshu', 'yuanshu-login-server'))
  for (const name of [...YUANSHU_DESKTOP_BUNDLES, ...YUANSHU_DESKTOP_EXTRA_BUNDLES]) {
    ensureDevelopmentProfilePlugin(join(home, 'profiles', 'desktop'), name, bundleSourceDirectory(name))
  }
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    DSH_HOME: home,
    // Web 登录与打包版行为对齐：登录交接 URL 与窗口同源，留在客户端内完成，
    // 否则 will-navigate 会把交接 URL 交给系统浏览器。可用 0 显式关闭。
    DSH_DESKTOP_WEB_LOGIN: process.env.DSH_DESKTOP_WEB_LOGIN ?? '1',
    DSH_DESKTOP_PRIMARY_RUNTIME_DIR: process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR ?? developmentRuntimeDirectory(),
    DSH_DESKTOP_HOST_INSPECT_PORT: String(hostPort),
    DSH_DESKTOP_OPEN_DEVTOOLS: process.env.DSH_DESKTOP_OPEN_DEVTOOLS ?? '1',
    ELECTRON_ENABLE_LOGGING: process.env.ELECTRON_ENABLE_LOGGING ?? '1',
  }
  console.log(`desktop development: DSH_HOME=${home}`)
  console.log(`desktop development: userData=${userData}`)
  console.log(`desktop development: inspectors main=${String(mainPort)}, renderer=${String(rendererPort)}, host=${String(hostPort)}`)
  if (process.platform === 'darwin') {
    const executable = prepareDevelopmentApp({ electron, arch, appRoot: APP_ROOT, directory: DEVELOPMENT_ROOT, home, userData,
      mainPort, rendererPort, hostPort, openDevtools: environment.DSH_DESKTOP_OPEN_DEVTOOLS! })
    await run(executable, [], APP_ROOT, environment)
    return
  }
  const runtime = isFocusPatchSupported(process.platform, arch)
    ? prepareDevelopmentElectron({ electron, directory: DEVELOPMENT_ROOT, platform: process.platform, arch })
    : electron
  if (runtime === electron) {
    console.warn(`desktop development: no focus patch for ${process.platform}/${arch}; the development runtime keeps stock focus routing`)
  }
  await run(runtime, [
    `--inspect=127.0.0.1:${String(mainPort)}`,
    `--remote-debugging-port=${String(rendererPort)}`,
    `--user-data-dir=${userData}`,
    APP_ROOT,
  ], APP_ROOT, environment)
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { 'skip-build': { type: 'boolean', default: false } } })
  if (!values['skip-build']) {
    await runPackageScript('build:artifacts', REPOSITORY_ROOT)
    await runPackageScript('build', APP_ROOT)
    // Without a C++ toolchain, development uses the consumers' unavailable-addon fallbacks.
    if (process.platform === 'darwin' || process.platform === 'win32') await runPackageScript('build:native', APP_ROOT).catch((error: unknown) => {
      console.warn(`desktop development: shared-texture addons not built: ${error instanceof Error ? error.message : String(error)}`)
    })
    // On Windows the capture helper is Desktop's own child, loaded from its package directory; it builds in packaging's
    // environment, the MSVC developer environment for this architecture. Without the helper, previews report it missing.
    if (process.platform === 'win32') {
      try {
        await run(process.execPath, [join(REPOSITORY_ROOT, 'packages/computer-use/app-cast/native/build.mjs'), '--arch', process.arch],
          REPOSITORY_ROOT, nativeBuildEnvironment(process.arch))
      } catch (error) {
        console.warn(`desktop development: application capture helper not built: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
  for (const path of [
    join(APP_ROOT, 'lib', 'main.js'),
    join(REPOSITORY_ROOT, 'apps', 'desktop-host', 'lib', 'index.js'),
  ]) {
    if (!existsSync(path)) throw new Error(`desktop development: missing built artifact ${path}`)
  }
  const version = packageVersion(join(APP_ROOT, 'package.json'), 'desktop package')
  const pnpmVersion = packageVersion(join(APP_ROOT, 'node_modules', 'pnpm', 'package.json'), 'pnpm package')
  const electron: unknown = createRequire(import.meta.url)('electron')
  if (typeof electron !== 'string') throw new Error('desktop development: electron executable is unavailable')
  // Under Rosetta, x64 Node can launch an arm64 Electron.
  const [nodeVersion, arch, extra] = execFileSync(electron, ['-p', 'process.versions.node + " " + process.arch'],
    { encoding: 'utf8', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }).trim().split(' ')
  if (!nodeVersion || !arch || extra !== undefined) {
    throw new Error(`desktop development: cannot determine the Node version and architecture of ${electron}`)
  }
  const release: DesktopRelease = {
    schemaVersion: 1,
    version,
    hostProtocolVersion: DESKTOP_HOST_PROTOCOL_VERSION,
    nodeVersion,
    pnpmVersion,
  }
  prepareDevelopmentProject({
    projectDir: join(DEVELOPMENT_ROOT, 'project'),
    cliDir: join(REPOSITORY_ROOT, 'apps', 'cli'),
    hostDir: join(REPOSITORY_ROOT, 'apps', 'desktop-host'),
    dependencyDir: join(REPOSITORY_ROOT, 'node_modules', '.pnpm', 'node_modules'),
    release,
    target: resolveDesktopBuildTarget(),
  })
  // 开发启动复用未变更的运行时产物，避免每次重装重拷数百 MB；打包流程仍走完整装配。
  await preparePrimaryRuntime({ reuse: true })
  await launchElectron(electron, arch)
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
