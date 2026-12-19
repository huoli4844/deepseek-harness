#!/usr/bin/env node
/**
 * Command-line entry for dsh.
 * @module @deepseek-ai/dsh/bin
 */

/* v8 ignore file -- built-bin acceptance exercises this self-executing dispatch. */

import { getDshRuntimeVersion, loadLayeredEnv, StartupError } from '@deepseek-ai/dsh-app-boot'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { parseDshArgs } from './args.ts'
import { reportStartupFailure } from './startup-diagnostics.ts'
import type { RunProfileOptions } from './profile-boot.ts'

/** Installation-owned dependencies supplied by a packaged CLI launcher. */
export type RunCliOptions = Pick<RunProfileOptions, 'packageManager'> & {
  /** Permit plugin commands for Desktop's existing profile; reserved for its installed carrier. */
  manageDesktopProfile?: boolean
}

/**
 * Run the public dsh command-line interface.
 * @param options - Package runtime and Desktop profile access supplied by the installation.
 * @returns a promise that settles when the selected command mode finishes.
 */
export async function runCli(options: RunCliOptions = {}): Promise<void> {
  const version = getDshRuntimeVersion()
  const { manageDesktopProfile, ...profileOptions } = options
  const invocation = parseDshArgs(process.argv.slice(2), version, manageDesktopProfile)

  const launchBundles = import.meta.main && import.meta.filename.endsWith('.ts')
    && (invocation.mode === 'profile' || invocation.mode === 'dump-config' || invocation.mode === 'dump-config-schema')
    && invocation.profile === 'web'
    ? ['@deepseek-ai/dsh-yuanshu-platform-core', '@deepseek-ai/dsh-yuanshu-doclib', '@deepseek-ai/dsh-yuanshu-skills', '@deepseek-ai/dsh-yuanshu-work-records', '@deepseek-ai/dsh-yuanshu-engineering-calendar', '@deepseek-ai/dsh-yuanshu-procurement-center', '@deepseek-ai/dsh-yuanshu-project-management', '@deepseek-ai/dsh-yuanshu-material-center', '@deepseek-ai/dsh-yuanshu-quality-center', '@deepseek-ai/dsh-yuanshu-finance-center', '@deepseek-ai/dsh-yuanshu-human-center', '@deepseek-ai/dsh-yuanshu-executive-center', '@deepseek-ai/dsh-yuanshu-public-center', '@deepseek-ai/dsh-yuanshu-my-tasks', '@deepseek-ai/dsh-yuanshu-feedback', '@deepseek-ai/dsh-yuanshu-ai-assistant', '@deepseek-ai/dsh-yuanshu-voice-runtime', '@deepseek-ai/dsh-yuanshu-tenant-runtime', '@deepseek-ai/dsh-yuanshu-avatar-voice', '@deepseek-ai/dsh-yuanshu-avatar-proactive', '@deepseek-ai/dsh-yuanshu-avatar-3d', '@deepseek-ai/dsh-experimental-plugin-market-bundle']
    : undefined

  switch (invocation.mode) {
    case 'exit':
      process.exitCode = invocation.exitCode
      return
    case 'profile': {
      const { runProfile } = await import('./profile-boot.ts')
      try {
        await runProfile({
          environment: loadLayeredEnv('dsh'),
          profile: invocation.profile,
          fromDefaultProfile: invocation.fromDefaultProfile,
          patchFiles: invocation.patches,
          launchBundles,
          args: invocation.args,
          ...profileOptions,
        })
      } catch (error) {
        if (!(error instanceof StartupError)) throw error
        await reportStartupFailure(error, { home: resolveDshHome(), version, profile: invocation.profile })
        process.exit(1)
      }
      break
    }
    case 'plugin': {
      const { runPlugin } = await import('./plugin.ts')
      process.exitCode = await runPlugin(invocation.profile, invocation.args, options.packageManager)
      break
    }
    case 'dump-config': {
      const { runDumpConfig } = await import('./dump-config.ts')
      runDumpConfig(
        invocation.profile,
        invocation.defaultOnly,
        invocation.patches,
        invocation.fromDefaultProfile,
        launchBundles,
      )
      break
    }
    case 'dump-config-schema': {
      const { runDumpConfigSchema } = await import('./dump-config-schema.ts')
      await runDumpConfigSchema(invocation.profile, invocation.patches, invocation.fromDefaultProfile, launchBundles)
      break
    }
    default:
      invocation satisfies never
      throw new Error(`dsh: unhandled invocation mode ${JSON.stringify(invocation)}`)
  }
}

if (import.meta.main) {
  await runCli()
}
