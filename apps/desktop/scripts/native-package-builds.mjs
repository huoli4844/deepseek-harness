/**
 * Shared by Desktop's native builds and the packaging checks of their binaries: the environment a build for a target
 * runs in, which on Windows is the MSVC developer environment `vcvarsall.bat` sets up for the target, with
 * `DSH_NODE_API_HEADERS` naming the root of Desktop's `node-api-headers` package (`include/` headers, `def/` Windows
 * symbol lists); and the check that a binary's object header matches the packaged operating system and CPU.
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'

/** Separates `vcvarsall.bat` output from the environment it leaves. */
const ENVIRONMENT_MARKER = '--- dsh native build environment ---'

/**
 * Whether a native binary's object header matches the packaged operating system and CPU.
 * @param {Buffer} bytes - Binary file contents.
 * @param {{ platform: string, arch: string }} target - Electron execution target.
 * @returns {boolean} True for a Mach-O, PE, or Linux ELF64 header for the target CPU.
 */
export function matchingArchitecture(bytes, target) {
  if (target.platform === 'linux') {
    // ELF64 little-endian headers carry e_machine at byte 18 (EM_X86_64 or EM_AARCH64).
    if (bytes.length < 64 || bytes.readUInt32BE(0) !== 0x7f454c46 || bytes[4] !== 2 || bytes[5] !== 1) return false
    const machine = bytes.readUInt16LE(18)
    return (target.arch === 'x64' && machine === 62) || (target.arch === 'arm64' && machine === 183)
  }
  if (target.platform === 'darwin') {
    if (bytes.length < 8 || bytes.readUInt32LE(0) !== 0xfeedfacf) return false
    const cpu = bytes.readUInt32LE(4)
    return (target.arch === 'x64' && cpu === 0x1000007) || (target.arch === 'arm64' && cpu === 0x100000c)
  }
  if (target.platform === 'win32' && bytes.length >= 64 && bytes.readUInt16LE(0) === 0x5a4d) {
    const offset = bytes.readUInt32LE(0x3c)
    if (offset > bytes.length - 6 || bytes.readUInt32LE(offset) !== 0x4550) return false
    const machine = bytes.readUInt16LE(offset + 4)
    return (target.arch === 'x64' && machine === 0x8664) || (target.arch === 'arm64' && machine === 0xaa64)
  }
  return false
}

/**
 * The `vcvarsall.bat` argument that targets `arch` from this build host.
 * @param {string} host - Build host architecture.
 * @param {string} arch - Target architecture.
 * @returns {string} The target itself on a matching host, otherwise `<host>_<target>`.
 */
export function vcvarsallTarget(host, arch) {
  return host === arch ? arch : `${host}_${arch}`
}

/**
 * Read the environment `set` printed after {@link ENVIRONMENT_MARKER}.
 * @param {string} output - Output of `vcvarsall.bat`, the marker, and `set`.
 * @returns {Record<string, string>} The environment variables after the marker; throws when the marker is missing.
 */
export function parseDeveloperEnvironment(output) {
  const lines = output.split(/\r?\n/u)
  // `echo` keeps the space before `&&`.
  const marker = lines.findIndex(line => line.trim() === ENVIRONMENT_MARKER)
  if (marker < 0) throw new Error('desktop native build: vcvarsall.bat printed no environment')
  /** @type {Record<string, string>} */
  const environment = {}
  for (const line of lines.slice(marker + 1)) {
    const separator = line.indexOf('=', 1)
    if (separator > 0) environment[line.slice(0, separator)] = line.slice(separator + 1)
  }
  return environment
}

/**
 * The environment native builds for a target run in: the packaging environment, or on Windows the MSVC developer
 * environment that `vcvarsall.bat` of the newest Visual Studio installation with the target's C++ tools sets up, with
 * `DSH_NODE_API_HEADERS` added.
 * @param {string} arch - Target architecture.
 * @param {NodeJS.ProcessEnv} environment - Packaging environment.
 * @returns {NodeJS.ProcessEnv} The build environment; throws when Windows lacks the target's C++ tools.
 */
export function nativeBuildEnvironment(arch, environment = process.env) {
  const headers = dirname(createRequire(import.meta.url).resolve('node-api-headers/package.json'))
  const targetPlatform = environment.DSH_DESKTOP_TARGET_PLATFORM ?? process.platform
  if (process.platform === 'darwin' && targetPlatform === 'win32') {
    return { ...windowsCrossCompilerEnvironment(arch, environment), DSH_NODE_API_HEADERS: headers }
  }
  return { ...toolchainEnvironment(arch, environment), DSH_NODE_API_HEADERS: headers }
}

const WINDOWS_CROSS_ARCHES = {
  x86: { xwin: 'x86', triple: 'i686-pc-windows-msvc', machine: 'x86' },
  x64: { xwin: 'x86_64', triple: 'x86_64-pc-windows-msvc', machine: 'x64' },
  arm64: { xwin: 'aarch64', triple: 'aarch64-pc-windows-msvc', machine: 'arm64' },
}

function writeIfChanged(path, content) {
  const previous = existsSync(path) ? readFileSync(path, 'utf8') : undefined
  if (previous === content) return
  writeFileSync(path, content)
  chmodSync(path, 0o755)
}

function resolveCrossClang(environment) {
  if (environment.DSH_WINDOWS_CROSS_CLANG) return environment.DSH_WINDOWS_CROSS_CLANG
  const located = spawnSync('xcrun', ['--find', 'clang'], { encoding: 'utf8', env: environment })
  const clang = located.status === 0 ? located.stdout.trim() : ''
  if (clang === '') throw new Error('windows cross build: run `xcode-select --install` so xcrun can find clang')
  return clang
}

function resolveCrossRustLld(environment) {
  if (environment.DSH_WINDOWS_CROSS_RUST_LLD) return environment.DSH_WINDOWS_CROSS_RUST_LLD
  const version = spawnSync('rustc', ['-vV'], { encoding: 'utf8', env: environment })
  const host = version.status === 0 ? /^host: (\S+)$/mu.exec(version.stdout)?.[1] : undefined
  const sysroot = spawnSync('rustc', ['--print', 'sysroot'], { encoding: 'utf8', env: environment })
  const root = sysroot.status === 0 ? sysroot.stdout.trim() : ''
  const candidate = host === undefined || root === '' ? '' : join(root, 'lib', 'rustlib', host, 'bin', 'rust-lld')
  if (candidate === '' || !existsSync(candidate)) {
    throw new Error('windows cross build: rust-lld is unavailable; install Rust or set DSH_WINDOWS_CROSS_RUST_LLD')
  }
  return candidate
}

/**
 * Environment for cross-compiling x86/x64 Windows C/C++ with Apple clang in clang-cl mode, lld, and the Windows SDK
 * unpacked by xwin. Used on macOS hosts targeting win32.
 * @param {string} arch - Compiler architecture: x86, x64, or arm64.
 * @param {NodeJS.ProcessEnv} environment - Packaging environment.
 * @returns {NodeJS.ProcessEnv} Environment with compiler and SDK paths.
 */
export function windowsCrossCompilerEnvironment(arch, environment = process.env) {
  const target = WINDOWS_CROSS_ARCHES[arch]
  if (target === undefined) throw new Error(`windows cross build: unsupported architecture ${arch}`)
  const root = environment.DSH_WINDOWS_CROSS_ROOT ?? join(homedir(), '.dsh-cross')
  const xwin = environment.DSH_WINDOWS_CROSS_XWIN_ROOT ?? join(root, 'xwin-sdk')
  const includeDirs = [
    join(xwin, 'crt', 'include'),
    join(xwin, 'sdk', 'include', 'ucrt'),
    join(xwin, 'sdk', 'include', 'shared'),
    join(xwin, 'sdk', 'include', 'um'),
    join(xwin, 'sdk', 'include', 'winrt'),
    join(xwin, 'sdk', 'include', 'cppwinrt'),
  ]
  const libDirs = [
    join(xwin, 'crt', 'lib', target.xwin),
    join(xwin, 'sdk', 'lib', 'um', target.xwin),
    join(xwin, 'sdk', 'lib', 'ucrt', target.xwin),
  ]
  const missing = [...includeDirs, ...libDirs].filter(directory => !existsSync(directory))
  if (missing.length > 0) {
    throw new Error(`windows cross build: missing Windows SDK paths under ${xwin}; install xwin output or set DSH_WINDOWS_CROSS_ROOT. Missing: ${missing.join(', ')}`)
  }
  const binDir = join(root, 'bin', `win-${arch}`)
  mkdirSync(binDir, { recursive: true })
  const clang = resolveCrossClang(environment)
  const rustLld = resolveCrossRustLld(environment)
  const clangWrapper = `import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { relative } from 'node:path'
const clang = ${JSON.stringify(clang)}
const target = ${JSON.stringify(target.triple)}
const includes = ${JSON.stringify(includeDirs)}
const args = process.argv.slice(2).map(argument => argument.startsWith('/') && existsSync(argument)
  ? relative(process.cwd(), argument) : argument)
const result = spawnSync(clang, ['--driver-mode=cl', \`--target=\${target}\`, '-fuse-ld=lld',
  ...includes.map(directory => \`/imsvc\${directory}\`), ...args], { stdio: 'inherit', env: process.env })
if (result.error) { console.error(result.error.message); process.exit(1) }
process.exit(result.status ?? 1)
`
  const lldWrapper = `import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { relative } from 'node:path'
const lld = ${JSON.stringify(rustLld)}
const libraries = ${JSON.stringify(libDirs)}
const args = process.argv.slice(2).map(argument => argument.startsWith('/') && existsSync(argument)
  ? relative(process.cwd(), argument) : argument)
const result = spawnSync(lld, ['-flavor', 'link', ...libraries.map(directory => \`/libpath:\${directory}\`), ...args],
  { stdio: 'inherit', env: process.env })
if (result.error) { console.error(result.error.message); process.exit(1) }
process.exit(result.status ?? 1)
`
  writeIfChanged(join(binDir, 'clang-cl.mjs'), clangWrapper)
  writeIfChanged(join(binDir, 'lld-link.mjs'), lldWrapper)
  const shell = (file) => `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(binDir, file))} "$@"\n`
  for (const name of ['cl', 'cl.exe', 'clang-cl']) writeIfChanged(join(binDir, name), shell('clang-cl.mjs'))
  for (const name of ['lld-link', 'link.exe']) writeIfChanged(join(binDir, name), shell('lld-link.mjs'))
  const dotnetRoot = environment.DSH_WINDOWS_CROSS_DOTNET_ROOT ?? join(root, 'dotnet')
  return {
    ...environment,
    PATH: [binDir, dotnetRoot, environment.PATH].filter(Boolean).join(delimiter),
    INCLUDE: includeDirs.join(delimiter),
    LIB: libDirs.join(delimiter),
    DOTNET_ROOT: dotnetRoot,
    DOTNET_CLI_HOME: join(root, 'dotnet-home'),
    NUGET_PACKAGES: join(root, 'nuget'),
    DOTNET_NOLOGO: '1',
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
  }
}

/**
 * @param {string} arch - Target architecture.
 * @param {NodeJS.ProcessEnv} environment - Packaging environment.
 * @returns {NodeJS.ProcessEnv} The packaging environment, or on Windows the target's MSVC developer environment.
 */
function toolchainEnvironment(arch, environment) {
  if (process.platform !== 'win32') return environment
  const component = new Map([
    ['x64', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64'],
    ['arm64', 'Microsoft.VisualStudio.Component.VC.Tools.ARM64'],
  ]).get(arch)
  if (!component) throw new Error(`desktop native build: unsupported Windows architecture ${arch}`)
  if (environment.VSCMD_ARG_TGT_ARCH === arch) return environment
  // Windows names are case-insensitive, but a copied environment object no longer is.
  const programFiles = Object.entries(environment).find(([name]) => name.toLowerCase() === 'programfiles(x86)')?.[1]
  const located = programFiles === undefined ? undefined : spawnSync(join(programFiles, 'Microsoft Visual Studio', 'Installer', 'vswhere.exe'),
    ['-latest', '-products', '*', '-requires', component, '-property', 'installationPath'], { encoding: 'utf8', env: environment, windowsHide: true })
  const installation = located?.status === 0 ? located.stdout.trim() : ''
  if (installation === '') throw new Error(`desktop native build: win32-${arch} needs Visual Studio C++ build tools (${component})`)
  const vcvarsall = join(installation, 'VC', 'Auxiliary', 'Build', 'vcvarsall.bat')
  const target = vcvarsallTarget(process.arch, arch)
  const result = spawnSync('cmd.exe', ['/d', '/s', '/c', `"call "${vcvarsall}" ${target} && echo ${ENVIRONMENT_MARKER} && set"`], {
    encoding: 'utf8', env: environment, windowsHide: true, windowsVerbatimArguments: true, maxBuffer: 16 * 1024 * 1024,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`desktop native build: vcvarsall.bat ${target} failed (${String(result.status)}): ${result.stdout}`)
  return parseDeveloperEnvironment(result.stdout)
}
