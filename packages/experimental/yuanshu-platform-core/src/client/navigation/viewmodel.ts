import { projectDetailTabs, projectDetailTabLabel } from '../modules/platform-home/project-selection-viewmodel.ts'
/** 把当前导航投影为模型可发现目录，保留真实入口标识，不依赖网络和组件。 */
import type { NavigationTarget } from '../../navigation/model.ts'
import type { MenuSection } from '../core/menu-model.ts'
import type { WorkbenchT } from '../app/page-api.ts'

/** 仅包含实际可用菜单和已迁移的外部业务面板，不恢复其他已删除业务菜单。 */
export function navigationTargets(sections: readonly MenuSection[], t: WorkbenchT): readonly NavigationTarget[] {
  const targets: NavigationTarget[] = sections.flatMap(section => section.entries.flatMap(entry =>
    [entry, ...(entry.children ?? [])].map(item => ({ id: item.id, title: t(item.label) }))))
  return [...targets, { id: 'procurement-center', title: '采购工作台' },
    { id: 'doclib', title: '资料中心' }, { id: 'personal-pages', title: '个人页' },
    { id: 'project-operations', title: '项目管理',
      tabs: projectDetailTabs.map(id => ({ id, title: projectDetailTabLabel(id, t) })) }]
}
