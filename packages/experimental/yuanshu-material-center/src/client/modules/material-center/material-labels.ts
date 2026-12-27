/** 物资中心已知类型和关键等级名称；只转换展示文本，不定义或修改后台取值。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 后台物料类型编码到中文名称；未知编码原样展示。 */
export function typeLabel(code: string, t: WorkbenchT): string {
  switch (code) {
    case '': return t('materialCenter.unspecified')
    case 'component': return '元器件'
    case 'raw': return '原材料'
    case 'part': return '零部件'
    case 'assembly': return '装配件'
    case 'package': return '包装材料'
    case 'product': return '成品'
    case 'tool': return '工装'
    case 'consumable': return '耗材'
    default: return code
  }
}

/** 后台关键等级编码到中文名称；未知编码原样展示。 */
export function levelLabel(code: string, t: WorkbenchT): string {
  switch (code) {
    case '': return t('materialCenter.unspecified')
    case 'critical': return '关键'
    case 'important': return '重要'
    case 'normal': return '普通'
    case 'high': return '高'
    case 'medium': return '中'
    case 'low': return '低'
    default: return code
  }
}
