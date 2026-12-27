/** 本地与元枢后台版本比对：只在两侧版本都已知且不一致时提醒。 */

interface SemanticVersion {
  readonly core: readonly [number, number, number]
  readonly prerelease: readonly string[]
}

function semanticVersion(value: string): SemanticVersion | undefined {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/u.exec(value.trim())
  if (match === null) return undefined
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] === undefined ? [] : match[4].split('.'),
  }
}

/**
 * 比较两个版本字符串；可按严格语义版本解析时按语义版本排序，否则按本地化字符串排序。
 * @param left - 左侧版本。
 * @param right - 右侧版本。
 * @returns 负数表示左侧较旧，正数表示左侧较新，0 表示相同。
 */
export function compareVersions(left: string, right: string): number {
  const a = semanticVersion(left)
  const b = semanticVersion(right)
  if (a === undefined || b === undefined) return left.trim().localeCompare(right.trim())
  for (let index = 0; index < 3; index += 1) {
    const difference = (a.core[index] ?? 0) - (b.core[index] ?? 0)
    if (difference !== 0) return difference
  }
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0
  if (a.prerelease.length === 0) return 1
  if (b.prerelease.length === 0) return -1
  const length = Math.max(a.prerelease.length, b.prerelease.length)
  for (let index = 0; index < length; index += 1) {
    const leftPart = a.prerelease[index]
    const rightPart = b.prerelease[index]
    if (leftPart === undefined) return -1
    if (rightPart === undefined) return 1
    if (leftPart === rightPart) continue
    const leftNumeric = /^\d+$/u.test(leftPart)
    const rightNumeric = /^\d+$/u.test(rightPart)
    if (leftNumeric && rightNumeric) return Number(leftPart) - Number(rightPart)
    if (leftNumeric) return -1
    if (rightNumeric) return 1
    return leftPart.localeCompare(rightPart)
  }
  return 0
}

/**
 * 判断本地版本与后台版本是否不一致；任一侧为空时无法判断，返回 false。
 * @param localVersion - 本机插件、技能或智能体版本。
 * @param remoteVersion - 元枢后台版本。
 * @returns 两侧版本都已知且不相同时返回 true。
 */
export function versionsMismatch(localVersion: string, remoteVersion: string): boolean {
  const local = localVersion.trim().replace(/^v/iu, '')
  const remote = remoteVersion.trim().replace(/^v/iu, '')
  return local !== '' && remote !== '' && local !== remote
}

/**
 * 根据本地与后台版本生成排序后的版本对比信息，供卡片提醒使用。
 * @param localVersion - 本机版本。
 * @param remoteVersion - 后台版本。
 * @returns 版本不一致时为 true，并给出哪一侧版本更新。
 */
export function versionComparison(localVersion: string, remoteVersion: string): {
  readonly mismatch: boolean
  readonly localNewer: boolean
} {
  const mismatch = versionsMismatch(localVersion, remoteVersion)
  return {
    mismatch,
    localNewer: mismatch && compareVersions(localVersion, remoteVersion) > 0,
  }
}
