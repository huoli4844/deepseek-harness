/** 会话只读工具仅返回当前员工在当前租户的授权信息。 */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { EmployeeAccessStore } from './employee-access.ts'
import type { BusinessForms } from './plugins/yuanshu-business-forms/index.ts'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from './host-locale.ts'

function employeeAccessTool(scope: Context, forms: BusinessForms, store: EmployeeAccessStore, language: HostLanguage) {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  return defineTool({
    name: 'business_current_employee_access',
    description: t(
      '读取当前会话绑定员工在所选租户下的角色和有效权限编码。权限字段为 null 时表示无法确认。业务操作仍须由后台鉴权。',
      'Read the roles and effective permission codes of the employee bound to this session under the selected tenant. A null permissions field means it cannot be verified. Business operations are still authorized by the backend.'),
    parameters: {},
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(_args, exec) {
      const lang = hostLanguage(scope)
      const agent = exec.agent
      if (!agent || agent.session.header.origin === 'subagent') {
        throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
      }
      const lease = forms.require(agent.id)
      if (lease.session !== agent.session) {
        throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
      }
      const { authorization, tenant } = lease.credential
      const access = await store.read(authorization, tenant)
      const current = forms.browser(agent.id, lease.credential)
      if (access.userId !== current.identity.user || access.tenantId !== String(current.identity.tenant)) {
        throw new Error(localized(lang, '无法核实当前会话的权限归属', 'Unable to verify the permission ownership of this session'))
      }
      return JSON.stringify({ roles: access.roles, permissions: access.permissions })
    },
  })
}

/** 从已验证的会话绑定读取权限，模型不能指定查询对象或租户；语言切换时重新注册工具描述。 */
export function registerEmployeeAccessTool(ctx: Context, forms: BusinessForms, store: EmployeeAccessStore): void {
  registerLocalizedTools(ctx, language => [ctx.tools.register(employeeAccessTool(ctx, forms, store, language))])
}
