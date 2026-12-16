import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { resolveDesktopPaths } from '../src/paths.ts'
import { createPluginProfile, DesktopProjectManager } from '../src/project-manager.ts'
import { YUANSHU_DESKTOP_BUNDLES } from '../src/yuanshu-product.ts'
import { runtimeFixture } from './runtime-fixture.ts'

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('desktop profile bundle repair', () => {
  it('restores missing Web bundles in existing profiles and keeps the repair idempotent', () => {
    const root = mkdtempSync(join(tmpdir(), 'dsh-desktop-profile-test-'))
    roots.push(root)
    const dsh = join(root, 'resources', 'dsh')
    runtimeFixture(dsh)
    const manager = new DesktopProjectManager(resolveDesktopPaths(join(root, '.dsh')), { dsh })
    createPluginProfile(manager.paths.profile)
    const manifestPath = join(manager.paths.profile, 'package.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      dependencies: Record<string, string>
      dsh: { profile: { bundles: string[] } }
    }
    manifest.dsh.profile.bundles = manifest.dsh.profile.bundles
      .filter(name => name !== '@deepseek-ai/dsh-base' && name !== '@deepseek-ai/dsh-web-app')
    manifest.dsh.profile.bundles.push('custom-plugin')
    manifest.dependencies['custom-plugin'] = '1.0.0'
    writeFileSync(manifestPath, JSON.stringify(manifest))

    createPluginProfile(manager.paths.profile)

    const repaired = JSON.parse(readFileSync(manifestPath, 'utf8')) as typeof manifest
    expect(repaired.dsh.profile.bundles.slice(0, 3)).toEqual([
      '@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host',
    ])
    expect(repaired.dsh.profile.bundles).toContain(YUANSHU_DESKTOP_BUNDLES[0])
    expect(repaired.dsh.profile.bundles).toContain('custom-plugin')
    expect(repaired.dependencies['custom-plugin']).toBe('1.0.0')
    const firstRepair = readFileSync(manifestPath, 'utf8')
    createPluginProfile(manager.paths.profile)
    expect(readFileSync(manifestPath, 'utf8')).toBe(firstRepair)
  })
})
