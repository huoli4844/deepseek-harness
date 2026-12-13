/** 项目管理页面容器；固定内容页复用工作台已验证的项目查询和详情组件。 */
import { PlatformHome } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { workbenchChinese, type WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>((value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))
export function Panel() { return <PlatformHome t={t} section="project-operations" onAnalyze={() => {}} /> }
