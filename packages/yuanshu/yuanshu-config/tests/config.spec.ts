/** 元枢固定配置读取、校验与路径解析测试。 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  loadYuanshuConfig,
  loadYuanshuConfigFile,
  resolveYuanshuConfigAssetPath,
  resolveYuanshuConfigPath,
  YuanshuConfigError,
} from '../src/index.ts'

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function baseConfig(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    endpoints: {
      platformApi: 'https://api.example.test/',
      mcpUrl: 'https://api.example.test/api/v1/client/mcp/',
      dataApi: 'https://data.example.test',
      doclibApi: 'https://docs.example.test',
      skillsApi: 'https://skills.example.test',
      feedbackApi: 'https://feedback.example.test',
      loginApi: 'https://login.example.test',
      tenantApi: 'https://tenant.example.test',
    },
    runtime: {
      mcpClientId: 'dsh-yuanshu',
      mcpStartupTimeoutMs: 30000,
      mcpRequestTimeoutMs: 90000,
      tenantsDir: 'tenants',
    },
    appUpdate: {
      url: '',
      channel: 'stable',
      autoCheck: true,
      checkIntervalMinutes: 360,
      autoDownload: true,
      requireUserConfirmation: true,
    },
    pluginMarket: {
      defaultIndexes: ['https://market.example.test/index.json'],
      allowUserIndexes: true,
    },
    pluginUpdates: {
      mode: 'auto',
      checkIntervalMinutes: 360,
      applyTiming: 'next-start',
      requireBuildScriptApproval: true,
    },
    presetPlugins: [{ id: 'demo', package: '@example/demo', enabled: true }],
  }
}

function writeConfig(content: unknown): string {
  const root = mkdtempSync(join(tmpdir(), 'yuanshu-config-'))
  roots.push(root)
  const configDir = join(root, 'config')
  mkdirSync(configDir, { recursive: true })
  const file = join(configDir, 'yuanshu.json')
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content, null, 2))
  return file
}

describe('元枢固定配置', () => {
  it('读取并规范化地址与字段', () => {
    const file = writeConfig(baseConfig())
    const loaded = loadYuanshuConfigFile({ file })
    expect(loaded.path).toBe(file)
    expect(loaded.config.endpoints.platformApi).toBe('https://api.example.test')
    expect(loaded.config.endpoints.mcpUrl).toBe('https://api.example.test/api/v1/client/mcp')
    expect(loaded.config.appUpdate.url).toBe('')
    expect(loaded.config.pluginMarket.defaultIndexes).toEqual(['https://market.example.test/index.json'])
    expect(loaded.config.presetPlugins).toEqual([{ id: 'demo', package: '@example/demo', enabled: true }])

    const platformConfig = baseConfig()
    ;(platformConfig.appUpdate as Record<string, unknown>).urls = {
      mac: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-mac/',
      win: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-win',
      linux: '',
    }
    const platformLoaded = loadYuanshuConfigFile({ file: writeConfig(platformConfig) })
    expect(platformLoaded.config.appUpdate.urls).toEqual({
      mac: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-mac',
      win: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-win',
    })

    const githubConfig = baseConfig()
    ;(githubConfig.appUpdate as Record<string, unknown>).urls = {
      mac: 'https://github.com/jasonhe0907/yuanshu-workbench-updates-mac',
      win: 'https://github.com/jasonhe0907/yuanshu-workbench-updates-win',
    }
    const githubLoaded = loadYuanshuConfigFile({ file: writeConfig(githubConfig) })
    expect(githubLoaded.config.appUpdate.urls).toEqual({
      mac: 'https://github.com/jasonhe0907/yuanshu-workbench-updates-mac',
      win: 'https://github.com/jasonhe0907/yuanshu-workbench-updates-win',
    })
  })

  it('按环境变量、资源目录和向上查找解析配置路径', () => {
    const file = writeConfig(baseConfig())
    expect(resolveYuanshuConfigPath({ env: { YUANSHU_CONFIG_FILE: file } })).toBe(file)
    const root = join(file, '..', '..')
    expect(resolveYuanshuConfigPath({ resourcesPath: root, env: {} })).toBe(file)
    const cwd = join(root, 'nested', 'dir')
    mkdirSync(cwd, { recursive: true })
    expect(resolveYuanshuConfigPath({ cwd, env: {} })).toBe(file)
  })

  it('把配置内相对资源路径解析到配置根目录', () => {
    const file = writeConfig(baseConfig())
    expect(resolveYuanshuConfigAssetPath('tenants', { file })).toBe(join(file, '..', '..', 'tenants'))
    expect(resolveYuanshuConfigAssetPath('/tmp/tenants', { file })).toBe('/tmp/tenants')
  })

  it('缺失文件与非法 JSON 抛出可定位错误', () => {
    const missing = join(tmpdir(), 'missing-yuanshu-config.json')
    expect(() => loadYuanshuConfig({ file: missing })).toThrow(YuanshuConfigError)
    const file = writeConfig('{ invalid json')
    expect(() => loadYuanshuConfig({ file })).toThrow(/不是有效的 JSON/u)
  })

  it('拒绝非法地址和缺失字段', () => {
    const invalidConfig = baseConfig()
    ;(invalidConfig.endpoints as Record<string, unknown>).skillsApi = 'http://localhost:8081'
    const file = writeConfig(invalidConfig)
    expect(() => loadYuanshuConfig({ file })).not.toThrow()
    ;(invalidConfig.endpoints as Record<string, unknown>).skillsApi = 'ftp://invalid'
    expect(() => loadYuanshuConfig({ file: writeConfig(invalidConfig) })).toThrow(/endpoints\.skillsApi/u)
    const missing = baseConfig()
    delete (missing.endpoints as Record<string, unknown>).mcpUrl
    expect(() => loadYuanshuConfig({ file: writeConfig(missing) })).toThrow(/endpoints\.mcpUrl/u)
  })

  it('校验软件更新、插件市场与预制插件字段', () => {
    const invalidUpdate = baseConfig()
    ;(invalidUpdate.appUpdate as Record<string, unknown>).url = 'not-a-url'
    expect(() => loadYuanshuConfig({ file: writeConfig(invalidUpdate) })).toThrow(/appUpdate\.url/u)
    const invalidPlatformUrl = baseConfig()
    ;(invalidPlatformUrl.appUpdate as Record<string, unknown>).urls = { mac: 'https://gitee.com/org/mac', win: 'ftp://invalid' }
    expect(() => loadYuanshuConfig({ file: writeConfig(invalidPlatformUrl) })).toThrow(/appUpdate\.urls\.win/u)
    const duplicateIndex = baseConfig()
    ;(duplicateIndex.pluginMarket as Record<string, unknown>).defaultIndexes = ['https://a.test/index.json', 'https://a.test/index.json']
    expect(() => loadYuanshuConfig({ file: writeConfig(duplicateIndex) })).toThrow(/不能重复/u)
    const duplicatePlugin = baseConfig()
    ;(duplicatePlugin.presetPlugins as unknown[]) = [
      { id: 'demo', package: '@example/demo', enabled: true },
      { id: 'demo', package: '@example/other', enabled: true },
    ]
    expect(() => loadYuanshuConfig({ file: writeConfig(duplicatePlugin) })).toThrow(/presetPlugins\[1\]\.id/u)
  })
})
