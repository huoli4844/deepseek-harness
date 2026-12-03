/** 新建表单的权限校验开关：宿主侧状态，写入 Harness 持久目录，client 与 server 两个 bundle 各自读写同一文件。
 * 不做内存缓存：两个打包产物各持一份模块实例，只有磁盘是双方一致的唯一事实源。 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir, tmpdir } from 'node:os'

/** 校验模式：enforce 表示打开表单前核对员工权限；bypass 表示跳过前台校验（后台保存仍逐次鉴权）。 */
export type CreatePermissionMode = 'enforce' | 'bypass'

/** 默认控制权限：治理规则要求对话新增先核对员工权限；测试期可在设置页切换为不控制，状态持久在磁盘。 */
const DEFAULT_MODE: CreatePermissionMode = 'enforce'

/** 开关状态文件放在 DSH_HOME 内；旧临时文件只用于首次迁移。 */
function modeFile(): string {
  return join(process.env.DSH_HOME?.trim() || join(homedir(), '.dsh'), 'yuanshu-workbench', 'settings', 'create-permission-mode.json')
}
const LEGACY_FILE = join(tmpdir(), 'dsh-holiday-calendar', 'create-permission-mode.json')

function isMode(value: unknown): value is CreatePermissionMode {
  return value === 'enforce' || value === 'bypass'
}

/** 读取当前校验模式；文件缺失或损坏时回退默认值。 */
export async function readCreatePermissionMode(): Promise<CreatePermissionMode> {
  for (const file of [modeFile(), LEGACY_FILE]) {
    try {
      const parsed: unknown = JSON.parse(await readFile(file, 'utf8'))
      const mode: unknown = typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'mode') : undefined
      if (isMode(mode)) {
        if (file === LEGACY_FILE) await writeCreatePermissionMode(mode)
        return mode
      }
    } catch {
      // 文件缺失或损坏时检查下一处，最后使用默认值。
    }
  }
  return DEFAULT_MODE
}

/** 写入校验模式：先落盘再返回；写盘失败时抛错，让设置页明确提示保存失败。 */
export async function writeCreatePermissionMode(mode: CreatePermissionMode): Promise<void> {
  const file = modeFile()
  await mkdir(join(file, '..'), { recursive: true, mode: 0o700 })
  await writeFile(file, JSON.stringify({ mode }), { mode: 0o600 })
}

/** 校验外部传入的模式值，非法输入返回 undefined。 */
export function parseCreatePermissionMode(value: unknown): CreatePermissionMode | undefined {
  return isMode(value) ? value : undefined
}
