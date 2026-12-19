/**
 * 专题下钻视图模型：把业务域目录映射为下钻卡片。
 *
 * 纯函数，不依赖 React 或网络；只提供跳转入口与说明，不复制其他工作台实现。
 */
import type { DrillViewModel } from '../view-model.ts'
import { DOMAIN_CATALOG } from './domains.ts'

/**
 * 构造专题下钻展示模型。
 * @returns 下钻卡片与只读说明。
 */
export function buildDrillViewModel(): DrillViewModel {
  return {
    cards: DOMAIN_CATALOG.map(entry => ({
      id: entry.id,
      title: entry.title,
      workbenchLabel: entry.workbenchLabel,
      panelId: entry.panelId,
      description: entry.description,
    })),
    note: '只读专题下钻：点击“打开工作台”跳转到对应业务主面板；总经理工作台不复制业务工作台实现，也不替代业务岗位写操作，写操作请到对应工作台按权限办理。',
  }
}
