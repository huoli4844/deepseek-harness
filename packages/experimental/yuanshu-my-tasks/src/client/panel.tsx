/** 待办事项页面容器；只显示当前账号可操作的本地待办。 */
import { TodosCard } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { workbenchChinese, type WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>((value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))
export function Panel() { return <TodosCard t={t} /> }
