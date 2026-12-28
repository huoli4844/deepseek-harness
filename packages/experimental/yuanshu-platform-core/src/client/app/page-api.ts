/** 元枢工作台共享的命名空间翻译与文案键类型。 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'

/** 命名空间翻译函数。 */
export type WorkbenchT = PropsLocale<'yuanshu.workbench'>['t']

/** 文案键类型再导出，页面组件无需重复引 locales。 */
export type { WorkbenchKey } from '../core/locales/locales.ts'
