/** 资料库右键菜单构造：按可用动作给出菜单项，不持有状态。 */
import type { DoclibT } from './model.ts'
import type { ContextMenuItem } from './components/FileContextMenu.tsx'

/** 知识库文档可执行动作。 */
export type RemoteMenuAction =
  | 'attach' | 'download' | 'preview' | 'delete' | 'properties' | 'copyName' | 'copyDirectory'

/**
 * 知识库文档右键菜单：保留下载、预览、属性与删除，重命名/移动受后台限制不提供。
 * @param t - 文案函数。
 * @param handlers - 动作处理函数。
 */
export function remoteMenuItems(
  t: DoclibT,
  handlers: Readonly<Partial<Record<RemoteMenuAction, () => void>>>,
): readonly ContextMenuItem[] {
  const labels: Readonly<Record<RemoteMenuAction, Parameters<DoclibT>[0]>> = {
    attach: 'doclib.menu.attachToChat',
    download: 'doclib.files.download',
    preview: 'doclib.menu.preview',
    delete: 'doclib.files.delete',
    properties: 'doclib.files.properties',
    copyName: 'doclib.menu.copyName',
    copyDirectory: 'doclib.menu.copyDirectory',
  }
  const order: readonly RemoteMenuAction[] = [
    'attach', 'download', 'preview', 'properties', 'delete', 'copyName', 'copyDirectory',
  ]
  const result: ContextMenuItem[] = []
  for (const action of order) {
    const run = handlers[action]
    if (run !== undefined) result.push({ id: action, label: t(labels[action]), run })
  }
  return result
}
