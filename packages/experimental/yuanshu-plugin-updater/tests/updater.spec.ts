/** 预制插件更新检查与自动应用测试。 */
import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { YuanshuConfig } from '@deepseek-ai/dsh-yuanshu-config'
import type { MarketListingEntry, MarketListingVersion } from '@deepseek-ai/dsh-plugin-market'
import type {
  BundleInfo, ChangeResult, InstallBundleOptions, PluginUpdateResult, UpdateBundleOptions,
} from '@deepseek-ai/dsh-plugin-manager/types'
import { findPresetUpdate, YuanshuPluginUpdater, type YuanshuPluginManager, type YuanshuPluginMarket } from '../src/updater.ts'
import { apply } from '../src/index.ts'

const PACKAGE = '@deepseek-ai/dsh-yuanshu-doclib'
const INDEX = 'https://market.example.test/index.json'

function config(overrides: Partial<Pick<YuanshuConfig, 'pluginUpdates'>> = {}): Pick<YuanshuConfig, 'presetPlugins' | 'pluginUpdates' | 'pluginMarket'> {
  return {
    presetPlugins: [{ id: 'doclib', package: PACKAGE, enabled: true }],
    pluginUpdates: {
      mode: 'auto', checkIntervalMinutes: 360, applyTiming: 'next-start', requireBuildScriptApproval: true,
      ...overrides.pluginUpdates,
    },
    pluginMarket: { defaultIndexes: [INDEX], allowUserIndexes: true },
  }
}

function bundle(overrides: Partial<BundleInfo> = {}): BundleInfo {
  return {
    name: PACKAGE, official: false, availability: 'installation', version: '1.0.0', enabled: true, installed: false,
    optional: false, removable: false, overridable: true, rows: [], overrides: [], ...overrides,
  }
}

function marketEntry(
  version: string,
  install: { readonly spec: string; readonly registry?: string },
  compatible = true,
): MarketListingEntry {
  const listed: MarketListingVersion = {
    version,
    publishTimestamp: 1_700_000_000,
    source: { type: 'npm', ...(install.registry === undefined ? {} : { registry: install.registry }) },
    engines: {},
    install,
    compatibility: compatible
      ? { compatible: true }
      : { compatible: false, runtimeVersion: '1.0.0', requirements: { 'engines.dsh': '>=9' }, exempted: false },
    update: false,
  }
  return {
    name: PACKAGE,
    metadata: { keywords: [], labels: [], sortKeys: {} },
    versions: [listed],
    defaultVersion: version,
    installation: { status: 'provided', installedVersion: '1.0.0' },
  }
}

function logs() {
  return { info: vi.fn<(message: string) => void>(), warn: vi.fn<(message: string) => void>() }
}

function updateResult(application: ChangeResult['application'], extra: Partial<ChangeResult> = {}): PluginUpdateResult {
  return {
    from: '1.0.0', to: '1.1.0', step: 'install',
    result: { changed: application === 'applied' || application === 'restart-required', application, stage: 'enable', target: PACKAGE, ...extra },
  }
}

describe('预制插件更新', () => {
  it('registers the updater service from the fixed configuration', async () => {
    const ctx = new Context()
    onTestFinished(async () => { await ctx.fiber.dispose() })
    const manager: YuanshuPluginManager = {
      listBundles: vi.fn(async (): Promise<readonly BundleInfo[]> => []),
      updateBundle: vi.fn(async () => updateResult('failed')),
      installBundle: vi.fn(async (): Promise<ChangeResult> => ({
        changed: false, application: 'failed', stage: 'install', target: '',
      })),
    }
    ctx.provide('pluginManager', manager as never)
    apply(ctx, {})
    expect(ctx.get('yuanshuPluginUpdater')).toBeInstanceOf(YuanshuPluginUpdater)
  })

  it('selects the highest newer compatible default version across configured indexes', async () => {
    const entries = new Map<string, MarketListingEntry | Error>([
      ['https://bad.example.test/index.json', new Error('offline')],
      ['https://same.example.test/index.json', marketEntry('1.0.0', { spec: `${PACKAGE}@1.0.0` })],
      [INDEX, marketEntry('1.1.0', { spec: `${PACKAGE}@1.1.0`, registry: 'https://registry.example.test/' })],
      ['https://newer.example.test/index.json', marketEntry('1.2.0', { spec: `${PACKAGE}@1.2.0` }, false)],
    ])
    const market: YuanshuPluginMarket = {
      entry: vi.fn(async (url: string) => {
        const value = entries.get(url)
        if (value instanceof Error) throw value
        return value
      }),
    }
    const found = await findPresetUpdate(market, [...entries.keys()], PACKAGE, '1.0.0')
    expect(found?.version.version).toBe('1.1.0')
    expect(found?.version.install).toEqual({ spec: `${PACKAGE}@1.1.0`, registry: 'https://registry.example.test/' })
    expect(await findPresetUpdate(market, [...entries.keys()], PACKAGE, '1.1.0')).toBeUndefined()
  })

  it('applies an overridable installation bundle update through updateBundle in auto mode', async () => {
    const currentBundle = bundle()
    const listBundles = vi.fn(async (): Promise<readonly BundleInfo[]> => [currentBundle])
    const updateBundle = vi.fn(async (
      _name: string, _version: string, _options?: UpdateBundleOptions,
    ): Promise<PluginUpdateResult> => updateResult('applied', { version: '1.1.0' }))
    const installBundle = vi.fn(async (_spec: string, _options?: InstallBundleOptions): Promise<ChangeResult> => ({
      changed: false, application: 'failed', stage: 'install', target: '',
    }))
    const manager: YuanshuPluginManager = { listBundles, updateBundle, installBundle }
    const market: YuanshuPluginMarket = {
      entry: vi.fn(async () => marketEntry('1.1.0', { spec: `${PACKAGE}@1.1.0`, registry: 'https://registry.example.test/' })),
    }
    const logger = logs()
    const updater = new YuanshuPluginUpdater(config(), manager, () => market, logger)

    const state = await updater.check()
    expect(updateBundle).toHaveBeenCalledWith(PACKAGE, '1.1.0', { registry: 'https://registry.example.test/' })
    expect(installBundle).not.toHaveBeenCalled()
    expect(state.applied).toEqual([{
      pluginId: 'doclib', package: PACKAGE, from: '1.0.0', to: '1.1.0', application: 'applied',
    }])
    expect(state.available).toEqual([])
    expect(state.errors).toEqual([])
    expect(updater.intervalMs).toBe(21_600_000)
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining(`${PACKAGE} 1.0.0 -> 1.1.0 (applied)`))
  })

  it('records available updates without applying them in notify mode and supports explicit apply', async () => {
    const listBundles = vi.fn(async (): Promise<readonly BundleInfo[]> => [bundle()])
    const updateBundle = vi.fn(async (): Promise<PluginUpdateResult> => updateResult('restart-required', {
      version: '1.1.0', restartReason: 'package-moved',
    }))
    const manager: YuanshuPluginManager = {
      listBundles, updateBundle,
      installBundle: vi.fn(async (_spec: string, _options?: InstallBundleOptions): Promise<ChangeResult> => ({
        changed: false, application: 'failed', stage: 'install', target: '',
      })),
    }
    const market: YuanshuPluginMarket = { entry: vi.fn(async () => marketEntry('1.1.0', { spec: `${PACKAGE}@1.1.0` })) }
    const updater = new YuanshuPluginUpdater(config({
      pluginUpdates: { mode: 'notify', checkIntervalMinutes: 360, applyTiming: 'next-start', requireBuildScriptApproval: true },
    }), manager, () => market, logs())

    const notified = await updater.check()
    expect(updateBundle).not.toHaveBeenCalled()
    expect(notified.available).toEqual([{
      pluginId: 'doclib', package: PACKAGE, installedVersion: '1.0.0', availableVersion: '1.1.0', spec: `${PACKAGE}@1.1.0`,
    }])
    expect(notified.applied).toEqual([])

    const applied = await updater.apply()
    expect(updateBundle).toHaveBeenCalledWith(PACKAGE, '1.1.0', {})
    expect(applied.available).toEqual([])
    expect(applied.applied).toEqual([{
      pluginId: 'doclib', package: PACKAGE, from: '1.0.0', to: '1.1.0',
      application: 'restart-required', restartReason: 'package-moved',
    }])
  })

  it('retries a blocked build script update only when approval is not required', async () => {
    const pending: ChangeResult = {
      changed: false, application: 'failed', stage: 'install', target: PACKAGE,
      packageResult: { exitCode: 1, output: 'blocked build scripts', truncated: false, logPath: '/install.log', kind: 'build-blocked' },
      pendingBuilds: ['esbuild'],
    }
    const listBundles = vi.fn(async (): Promise<readonly BundleInfo[]> => [bundle()])
    const makeUpdater = (requireBuildScriptApproval: boolean) => {
      const updateBundle = vi.fn(async (
        _name: string, _version: string, options?: UpdateBundleOptions,
      ): Promise<PluginUpdateResult> => options?.approvedBuilds === undefined
        ? { from: '1.0.0', to: '1.1.0', step: 'install', result: pending }
        : updateResult('applied', { version: '1.1.0', approvedBuilds: options.approvedBuilds }))
      const manager: YuanshuPluginManager = {
        listBundles, updateBundle,
        installBundle: vi.fn(async (_spec: string, _options?: InstallBundleOptions): Promise<ChangeResult> => ({
          changed: false, application: 'failed', stage: 'install', target: '',
        })),
      }
      const market: YuanshuPluginMarket = { entry: vi.fn(async () => marketEntry('1.1.0', { spec: `${PACKAGE}@1.1.0` })) }
      return { updater: new YuanshuPluginUpdater(config({
        pluginUpdates: { mode: 'auto', checkIntervalMinutes: 360, applyTiming: 'next-start', requireBuildScriptApproval },
      }), manager, () => market, logs()), updateBundle }
    }

    const automatic = makeUpdater(false)
    const applied = await automatic.updater.check()
    expect(automatic.updateBundle).toHaveBeenCalledTimes(2)
    expect(automatic.updateBundle).toHaveBeenLastCalledWith(PACKAGE, '1.1.0', { approvedBuilds: ['esbuild'] })
    expect(applied.applied[0]?.application).toBe('applied')

    const guarded = makeUpdater(true)
    const refused = await guarded.updater.check()
    expect(guarded.updateBundle).toHaveBeenCalledTimes(1)
    expect(refused.errors).toEqual([{ pluginId: 'doclib', package: PACKAGE, message: expect.stringContaining('等待构建脚本审批：esbuild') as string }])
  })
})
