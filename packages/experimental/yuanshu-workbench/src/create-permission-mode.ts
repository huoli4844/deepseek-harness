/** 新建表单的权限校验开关：宿主侧状态，磁盘持久化，client 与 server 两个 bundle 各自读写同一文件。
 * 不做内存缓存：两个打包产物各持一份模块实例，只有磁盘是双方一致的唯一事实源。 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

/** 校验模式：enforce 表示打开表单前核对员工权限；bypass 表示跳过前台校验（后台保存仍逐次鉴权）。 */
export type CreatePermissionMode = 'enforce' | 'bypass'

/** 默认控制权限：治理规则要求对话新增先核对员工权限；测试期可在设置页切换为不控制，状态持久在磁盘。 */
const DEFAULT_MODE: CreatePermissionMode = 'enforce'

/** 开关状态文件；与节假日缓存同目录，避免引入业务数据目录依赖。 */
const MODE_FILE = join(tmpdir(), 'dsh-holiday-calendar', 'create-permission-mode.json')

function isMode(value: unknown): value is CreatePermissionMode {
  return value === 'enforce' || value === 'bypass'
}

/** 读取当前校验模式；文件缺失或损坏时回退默认值。 */
export async function readCreatePermissionMode(): Promise<CreatePermissionMode> {
  try {
    const parsed: unknown = JSON.parse(await readFile(MODE_FILE, 'utf8'))
    const mode = (parsed as Record<string, unknown>).mode
    if (isMode(mode)) return mode
  } catch {
    // 首次运行或文件损坏时按默认值处理。
  }
  return DEFAULT_MODE
}

/** 写入校验模式：先落盘再返回；写盘失败时抛错，让设置页明确提示保存失败。 */
export async function writeCreatePermissionMode(mode: CreatePermissionMode): Promise<void> {
  await mkdir(join(MODE_FILE, '..'), { recursive: true })
  await writeFile(MODE_FILE, JSON.stringify({ mode }))
}

/** 校验外部传入的模式值，非法输入返回 undefined。 */
export function parseCreatePermissionMode(value: unknown): CreatePermissionMode | undefined {
  return isMode(value) ? value : undefined
}
