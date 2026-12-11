/** 工作方法文案契约；不依赖工作台或网络。 */
import { labels0 } from './labels-procurementChain.ts'
import { labels1 } from './labels-qualityChain.ts'
import { labels2 } from './labels-adminChain.ts'
import { labels3 } from './labels-materialsChain.ts'
import { labels4 } from './labels-financeChain.ts'
import { labels5 } from './labels-devChain.ts'
import { labels6 } from './labels-hrChain.ts'
import { labels7 } from './labels-supplierChain.ts'
export const methodLabels = { ...labels0, ...labels1, ...labels2, ...labels3, ...labels4, ...labels5, ...labels6, ...labels7, 'nav.workMethods': '工作方法' } as const
/** 工作方法文案键。 */
export type WorkbenchKey = keyof typeof methodLabels
/** 纯文案函数。 */
export type WorkbenchT = (key: WorkbenchKey, params?: Readonly<Record<string, unknown>>) => string
