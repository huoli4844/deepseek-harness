/** Experimental package identities, publication policy, and npm names. */

/**
 * Experimental packages whose npm names omit the experimental prefix, by directory. Every new experimental package
 * belongs here so that promotion keeps its name; isolation checks and plugin-record ownership recognize an unprefixed
 * experimental name only through this map.
 */
export const EXPERIMENTAL_PACKAGE_NAME_EXCEPTIONS: Readonly<Record<string, string>> = {
  'packages/experimental/yuanshu-engineering-calendar': '@deepseek-ai/dsh-yuanshu-engineering-calendar',
  'packages/experimental/yuanshu-work-records': '@deepseek-ai/dsh-yuanshu-work-records',
  'packages/experimental/yuanshu-procurement-center': '@deepseek-ai/dsh-yuanshu-procurement-center',
  'packages/experimental/yuanshu-project-management': '@deepseek-ai/dsh-yuanshu-project-management',
  'packages/experimental/yuanshu-material-center': '@deepseek-ai/dsh-yuanshu-material-center',
  'packages/experimental/yuanshu-quality-center': '@deepseek-ai/dsh-yuanshu-quality-center',
  'packages/experimental/yuanshu-executive-center': '@deepseek-ai/dsh-yuanshu-executive-center',
  'packages/experimental/yuanshu-public-center': '@deepseek-ai/dsh-yuanshu-public-center',
  'packages/experimental/yuanshu-finance-center': '@deepseek-ai/dsh-yuanshu-finance-center',
  'packages/experimental/yuanshu-human-center': '@deepseek-ai/dsh-yuanshu-human-center',
  'packages/experimental/yuanshu-my-tasks': '@deepseek-ai/dsh-yuanshu-my-tasks',
  'packages/experimental/yuanshu-feedback': '@deepseek-ai/dsh-yuanshu-feedback',
  'packages/experimental/yuanshu-ai-assistant': '@deepseek-ai/dsh-yuanshu-ai-assistant',
  'packages/experimental/yuanshu-avatar-voice': '@deepseek-ai/dsh-yuanshu-avatar-voice',
  'packages/experimental/yuanshu-avatar-proactive': '@deepseek-ai/dsh-yuanshu-avatar-proactive',
  'packages/experimental/yuanshu-avatar-3d': '@deepseek-ai/dsh-yuanshu-avatar-3d',
  'packages/experimental/yuanshu-voice-runtime': '@deepseek-ai/dsh-yuanshu-voice-runtime',
  'packages/experimental/yuanshu-tenant-runtime': '@deepseek-ai/dsh-yuanshu-tenant-runtime',
  'packages/experimental/yuanshu-plugin-updater': '@deepseek-ai/dsh-yuanshu-plugin-updater',
  'packages/experimental/exec-host-local': '@deepseek-ai/dsh-exec-host-local',
  'packages/experimental/exec-host-ssh-config': '@deepseek-ai/dsh-exec-host-ssh-config',
  'packages/experimental/exec-host': '@deepseek-ai/dsh-exec-host',
  'packages/experimental/exec-host-ssh': '@deepseek-ai/dsh-exec-host-ssh',
  'packages/experimental/exec-host-policy': '@deepseek-ai/dsh-exec-host-policy',
  'packages/experimental/timeline': '@deepseek-ai/dsh-timeline',
  'packages/experimental/client-ui-office-frame-forwarding': '@deepseek-ai/dsh-client-ui-office-frame-forwarding',
  'packages/experimental/office-frame-forwarding-bundle': '@deepseek-ai/dsh-office-frame-forwarding-bundle',
  'packages/experimental/tool-session-query': '@deepseek-ai/dsh-tool-session-query',
  'packages/experimental/session-title-all-prompts-llm': '@deepseek-ai/dsh-session-title-all-prompts-llm',
  'packages/experimental/tool-terminal': '@deepseek-ai/dsh-tool-terminal',
  'packages/experimental/terminal-panel': '@deepseek-ai/dsh-terminal-panel',
  'packages/experimental/skill-badge': '@deepseek-ai/dsh-skill-badge',
  'packages/experimental/hook-protocol': '@deepseek-ai/dsh-hook-protocol',
  'packages/experimental/hooks-claude-code': '@deepseek-ai/dsh-hooks-claude-code',
  'packages/experimental/hooks-codex': '@deepseek-ai/dsh-hooks-codex',
  'packages/experimental/webhook': '@deepseek-ai/dsh-webhook',
  'packages/experimental/webhook-github': '@deepseek-ai/dsh-webhook-github',
  'packages/experimental/forge-gitlab': '@deepseek-ai/dsh-forge-gitlab',
  'packages/experimental/deepseek-chat-import': '@deepseek-ai/dsh-deepseek-chat-import',
  'packages/experimental/client-ui-voice-conversation': '@deepseek-ai/dsh-client-ui-voice-conversation',
  'packages/experimental/session-auto-resume': '@deepseek-ai/dsh-session-auto-resume',
  'packages/experimental/im': '@deepseek-ai/dsh-im',
  'packages/experimental/im-connector': '@deepseek-ai/dsh-im-connector',
  'packages/experimental/im-connector-lark': '@deepseek-ai/dsh-im-connector-lark',
  'packages/experimental/im-connector-qq': '@deepseek-ai/dsh-im-connector-qq',
  'packages/experimental/client-ui-im-connector': '@deepseek-ai/dsh-client-ui-im-connector',
  'packages/experimental/im-bundle': '@deepseek-ai/dsh-im-bundle',
  'packages/experimental/im-session-commands': '@deepseek-ai/dsh-im-session-commands',
  'packages/experimental/im-telegram-store': '@deepseek-ai/dsh-im-telegram-store',
  'packages/experimental/speech-to-text-deepseek': '@deepseek-ai/dsh-speech-to-text-deepseek',
  'packages/experimental/sandbox-policy-git': '@deepseek-ai/dsh-sandbox-policy-git',
  'packages/experimental/client-ui-connectors': '@deepseek-ai/dsh-client-ui-connectors',
  'packages/experimental/client-ui-exec-host': '@deepseek-ai/dsh-client-ui-exec-host',
  'packages/experimental/client-ui-worktree': '@deepseek-ai/dsh-client-ui-worktree',
  'packages/experimental/text-to-speech': '@deepseek-ai/dsh-text-to-speech',
  'packages/experimental/text-to-speech-deepseek': '@deepseek-ai/dsh-text-to-speech-deepseek',
  'packages/experimental/read-aloud': '@deepseek-ai/dsh-read-aloud',
  'packages/experimental/client-ui-read-aloud': '@deepseek-ai/dsh-client-ui-read-aloud',
  'packages/experimental/read-aloud-bundle': '@deepseek-ai/dsh-read-aloud-bundle',
  'packages/experimental/client-ui-sidechat': '@deepseek-ai/dsh-client-ui-sidechat',
  'packages/experimental/client-ui-slot-inspector': '@deepseek-ai/dsh-client-ui-slot-inspector',
  'packages/experimental/llm-mock': '@deepseek-ai/dsh-llm-mock',
  'packages/experimental/yuanshu-doclib': '@deepseek-ai/dsh-yuanshu-doclib',
  'packages/experimental/yuanshu-organization-center': '@deepseek-ai/dsh-yuanshu-organization-center',
  'packages/experimental/yuanshu-profile-center': '@deepseek-ai/dsh-yuanshu-profile-center',
  'packages/experimental/yuanshu-skills': '@deepseek-ai/dsh-yuanshu-skills',
  'packages/experimental/yuanshu-platform-core': '@deepseek-ai/dsh-yuanshu-platform-core',
} satisfies Record<`packages/experimental/${string}`, `@deepseek-ai/dsh-${string}`>

/** Legacy npm namespace, allowed only in `LEGACY_PREFIXED_EXPERIMENTAL_PACKAGE_DIRECTORIES`. */
export const EXPERIMENTAL_PACKAGE_NAME_PREFIX = '@deepseek-ai/dsh-experimental-'

/** Existing experimental packages that keep the legacy prefix until a rename; this list must not grow. */
export const LEGACY_PREFIXED_EXPERIMENTAL_PACKAGE_DIRECTORIES: readonly string[] = [
  'packages/experimental/api-speech-to-text',
  'packages/experimental/auto-review',
  'packages/experimental/badge-skill-bundle',
  'packages/experimental/browser-use-chrome-devtools-mcp',
  'packages/experimental/browser-use-playwright-mcp',
  'packages/experimental/browser-use-runtime',
  'packages/experimental/browser-use-stagehand-native',
  'packages/experimental/claude-code-mods',
  'packages/experimental/client-ui-claude-code-mods',
  'packages/experimental/client-ui-cot-translation',
  'packages/experimental/client-ui-forge',
  'packages/experimental/client-ui-stats',
  'packages/experimental/client-ui-voice-input',
  'packages/experimental/computer-use-cua-driver-mcp',
  'packages/experimental/computer-use-cua-driver-native',
  'packages/experimental/cot-translation-bundle',
  'packages/experimental/forge',
  'packages/experimental/forge-bundle',
  'packages/experimental/forge-github',
  'packages/experimental/forge-session',
  'packages/experimental/inspector',
  'packages/experimental/inspector-profile',
  'packages/experimental/liveshare',
  'packages/experimental/liveshare-protocol',
  'packages/experimental/plugin-market-bundle',
  'packages/experimental/session-inspector',
  'packages/experimental/session-search',
  'packages/experimental/session-titles-bundle',
  'packages/experimental/speech-to-text',
  'packages/experimental/speech-to-text-sensevoice',
  'packages/experimental/subagent-oar',
  'packages/experimental/terminal-bundle',
  'packages/experimental/tool-subagent-oar',
  'packages/experimental/tool-worktree',
  'packages/experimental/translator',
  'packages/experimental/voice-input-bundle',
  'packages/experimental/webworker-packer',
  'packages/experimental/webworker-runtime',
  'packages/experimental/worktree',
]
const unprefixedNames = new Set(Object.values(EXPERIMENTAL_PACKAGE_NAME_EXCEPTIONS))

/**
 * Identify an experimental npm package independently of its installed directory.
 * @param name - complete npm package name, without a version or subpath.
 * @returns Whether the name uses the legacy prefix or appears in `EXPERIMENTAL_PACKAGE_NAME_EXCEPTIONS`.
 */
export function isExperimentalPackageName(name: string): boolean {
  return name.startsWith(EXPERIMENTAL_PACKAGE_NAME_PREFIX) || unprefixedNames.has(name)
}

/**
 * Find experimental identities in module ids, paths, subpaths, or npm alias specifications.
 * @param reference - package reference or bundler/runtime module identifier.
 * @returns Whether a delimited package name identifies an experimental capability.
 */
export function hasExperimentalPackageReference(reference: string): boolean {
  const normalized = reference.replaceAll('\\', '/')
  return [...normalized.matchAll(/(?:^|[/:\u0000])(@deepseek-ai\/[^/@?#:\s]+)(?=$|[/@?#:])/g)]
    .some(([, name]) => name !== undefined && isExperimentalPackageName(name))
}

/**
 * Derive the package-owned plugin record namespace without changing persisted names.
 * @param name - complete experimental npm package name.
 * @returns Capability suffix, or undefined for a non-experimental name.
 */
export function experimentalPackageRecordNamespace(name: string): string | undefined {
  if (!isExperimentalPackageName(name)) return undefined
  return name.slice(name.startsWith(EXPERIMENTAL_PACKAGE_NAME_PREFIX) ? EXPERIMENTAL_PACKAGE_NAME_PREFIX.length : '@deepseek-ai/dsh-'.length)
}

/** 插件更名后，历史会话仍按原记录名读取归属、流程目标和成功回执。 */
export const PERSISTED_RECORD_OWNERS: ReadonlyMap<string, string> = new Map([
  ['plugin:yuanshu-workbench/account-owner', '@deepseek-ai/dsh-yuanshu-platform-core'],
  ['plugin:yuanshu-workbench/flow-success', '@deepseek-ai/dsh-yuanshu-platform-core'],
  ['plugin:yuanshu-workbench/flow-target', '@deepseek-ai/dsh-yuanshu-platform-core'],
])

/** Experimental packages excluded from public releases and npm baselines. */
export const PRIVATE_EXPERIMENTAL_PACKAGE_DIRECTORIES: readonly string[] = []

/**
 * Whether an experimental package publishes under the default-public policy.
 * @param directory - repository-relative package directory.
 * @param privateDirectories - experimental directories excluded from publication.
 * @returns Whether the package publishes with the dsh family.
 */
export function isPublicExperimentalPackageDirectory(
  directory: string,
  privateDirectories: readonly string[] = PRIVATE_EXPERIMENTAL_PACKAGE_DIRECTORIES,
): boolean {
  return /^packages\/experimental\/[^/]+$/.test(directory)
    && !privateDirectories.includes(directory)
}
