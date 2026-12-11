/** 采购展示层文案签名：只定义组件消费的显示能力，不复用工作台页面上下文。 */
import type { ProcurementT } from '../modules/procurement-center/model.ts'

/** 兼容领域组件中的旧类型名。 */
export type { ProcurementT }
export type WorkbenchT = ProcurementT
