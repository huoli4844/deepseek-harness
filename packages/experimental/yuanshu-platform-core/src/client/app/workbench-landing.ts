/** 岗位工作台的恢复页策略；只处理已迁移的视图，不改变插件导航和数据权限。 */
import type { ViewId } from '../core/model.ts'

/** 已迁移页面恢复到岗位首页，员工主动点击业务入口仍由插件导航处理。 */
export function workbenchLanding(view: ViewId): ViewId {
  return ['doclib', 'work-methods', 'calendar', 'weekly-daily-reports', 'procurement-center',
    'project-operations', 'material-center', 'quality-center', 'finance-center', 'human-center', 'tasks'].includes(view)
    ? 'dashboard' : view
}
