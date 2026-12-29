/** macOS development bundle that loads the current workspace through Electron. */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { loadYuanshuConfig } from '@deepseek-ai/dsh-yuanshu-config'
import { FOCUS_PATCH_REVISION, isFocusPatchSupported, patchElectronBinary } from '../packaging/electron-focus-patch/patch.ts'

/** Workspace and runtime settings captured for Launch Services cold starts. */
export interface DevelopmentAppOptions {
  readonly electron: string
  /** Architecture reported by the installed Electron executable. */
  readonly arch: string
  readonly appRoot: string
  readonly directory: string
  readonly home: string
  readonly userData: string
  readonly mainPort: number
  readonly rendererPort: number
  readonly hostPort: number
  readonly openDevtools: string
}

function quote(value: string): string { return `'${value.replaceAll("'", "'\\''")}'` }

/** Display name kept when the platform OEM config cannot be reached. */
const FALLBACK_PRODUCT_NAME = '元枢 · AI 智慧领域大脑'

/**
 * Read the system name from the public OEM config so the Dock tooltip, the
 * application menu, and the About panel match the platform branding.
 * @returns Trimmed backend name, or the fallback when the request fails.
 */
function productName(): string {
  try {
    return fetchProductName()
  } catch (_unavailableConfigOrBackend) {
    // Keep the development name when the config or backend is unavailable.
    return FALLBACK_PRODUCT_NAME
  }
}

/** Read the OEM system name from the configured background service. */
function fetchProductName(): string {
  const url = `${loadYuanshuConfig().endpoints.platformApi.replace(/\/+$/u, '')}/api/v1/oem-configs/public`
  const body = execFileSync('/usr/bin/curl', ['-fsS', '--max-time', '3', url], { encoding: 'utf8' })
  const name = (JSON.parse(body) as { data?: { system_name?: unknown } }).data?.system_name
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : FALLBACK_PRODUCT_NAME
}

/** 系统名称仅用作应用包单段文件名，过滤路径字符，不改变用户数据目录或应用标识。 */
export function developmentBundleName(name: string): string {
  const safe = name.replace(/[\p{Cc}\\/:]/gu, ' ').trim().slice(0, 100)
  return `${safe || FALLBACK_PRODUCT_NAME}.app`
}

/**
 * Prepare and register a disposable .app. Only a successfully signed bundle can be reused.
 * @param options - Current workspace, Electron binary, and private development locations.
 * @returns executable used by the supported desktop development launcher.
 */
export function prepareDevelopmentApp(options: DevelopmentAppOptions): string {
  const source = dirname(dirname(dirname(options.electron)))
  const displayName = productName()
  const bundle = join(options.directory, developmentBundleName(displayName))
  const executable = join(bundle, 'Contents', 'MacOS', 'HarnessDev')
  const stamp = join(options.directory, 'dsh-development.json')
  const launcher = developmentLauncher(options, bundle)
  const identity = JSON.stringify({ ...options, displayName, launcher, focusPatch: FOCUS_PATCH_REVISION,
    plist: readFileSync(join(source, 'Contents', 'Info.plist'), 'utf8') })
  if (!existsSync(executable) || !existsSync(stamp) || readFileSync(stamp, 'utf8') !== identity) {
    rmSync(stamp, { force: true })
    rmSync(bundle, { recursive: true, force: true })
    execFileSync('/usr/bin/ditto', [source, bundle])
    const plist = join(bundle, 'Contents', 'Info.plist')
    const values = {
      CFBundleIdentifier: `com.deepseek.harness.dev.${createHash('sha256').update(options.appRoot).digest('hex').slice(0, 12)}`,
      CFBundleName: displayName,
      CFBundleDisplayName: displayName,
      CFBundleExecutable: 'HarnessDev',
      CFBundleURLTypes: [{ CFBundleURLName: '元枢 · AI 智慧领域大脑', CFBundleURLSchemes: ['yuanshu'], CFBundleTypeRole: 'Viewer' }],
    }
    for (const [key, value] of Object.entries(values)) {
      execFileSync('/usr/bin/plutil', ['-replace', key, '-json', JSON.stringify(value), plist])
    }
    writeFileSync(executable, launcher, { mode: 0o755 })
    if (isFocusPatchSupported('darwin', options.arch)) {
      patchElectronBinary(join(bundle, 'Contents', 'Frameworks', 'Electron Framework.framework', 'Versions', 'A',
        'Electron Framework'), 'darwin', options.arch)
    } else {
      console.warn(`desktop development: no focus patch for darwin/${options.arch}; the development runtime keeps stock focus routing`)
    }
    execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'pipe' })
    writeFileSync(stamp, identity, { mode: 0o600, flag: 'wx' })
  }
  execFileSync('/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', ['-f', bundle])
  return executable
}

/**
 * Create the development executable used by both the CLI and Launch Services.
 * @param options - Persisted development locations and debugging settings.
 * @param bundle - Generated application bundle.
 * @returns shell program with literal arguments and environment values.
 */
export function developmentLauncher(options: DevelopmentAppOptions, bundle: string): string {
  const environment = {
    DSH_HOME: options.home,
    DSH_DESKTOP_DEV_APP: '1',
    DSH_DESKTOP_HOST_INSPECT_PORT: String(options.hostPort),
    DSH_DESKTOP_OPEN_DEVTOOLS: options.openDevtools,
    ELECTRON_ENABLE_LOGGING: '1',
  }
  const args = [
    join(bundle, 'Contents', 'MacOS', 'Electron'),
    `--inspect=127.0.0.1:${String(options.mainPort)}`,
    `--remote-debugging-port=${String(options.rendererPort)}`,
    `--user-data-dir=${options.userData}`,
    options.appRoot,
  ]
  return [
    '#!/bin/sh',
    ...Object.entries(environment).map(([key, value]) => `export ${key}=${quote(value)}`),
    `cd ${quote(options.appRoot)}`,
    `exec ${args.map(quote).join(' ')} "$@"`,
    '',
  ].join('\n')
}
