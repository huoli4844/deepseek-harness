/** 业务登记宿主：只为已绑定会话打开预填表单，不提供模型写入能力。 */
import { enterpriseRead } from '../../business-forms/enterprise-read-policy.ts'
import { CapabilityCatalogStore } from '../../capability-catalog/store.ts'
import { projectDeletePath } from './project-delete-preview.ts'
import type { Context } from '@deepseek-ai/cordis'
import { registerBatchImports } from '../yuanshu-batch-import/index.ts'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import { registerBusinessRecordSkills } from './capability-skill.ts'
import { createSwaggerLookup } from './swagger-create-catalog.ts'
import type { EmployeeAccessStore } from '../../employee-access.ts'
import { createDynamicRegistry } from './dynamic-registry.ts'
import { checkActionAccess, createAccessError } from './action-access.ts'
import { registerSwaggerLogin } from './swagger-login-route.ts'
import { createRecordChangeRegistry } from './record-change-registry.ts'
import { registerDeleteReviewGuidance } from './delete-review-guidance.ts'
import { registerRecordChangeTools } from './record-change-tools.ts'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from '../../host-locale.ts'

function businessIntakeTools(ctx: Context, forms: BusinessForms, lookup: ReturnType<typeof createSwaggerLookup>,
  dynamic: ReturnType<typeof createDynamicRegistry>, previewEnabled: boolean, access: EmployeeAccessStore | undefined,
  language: HostLanguage) {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  return [
    defineTool({
      name: 'business_find_create_target',
      description: t(
        '根据业务对象名称或已核实的表名，查询新增表单是否就绪，或后台是否有新增契约。请传入对象名称，省略新建等动词。此工具只查询能力。',
        'Query whether a create form is ready or whether the backend has a create contract, using a business object name or verified table name. Pass the object name and omit verbs such as create. This tool only queries capability.'),
      parameters: { target: { type: 'string', required: true } },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      async execute(args, exec) {
        const lang = hostLanguage(ctx)
        const agent = exec.agent
        if (!agent || agent.session.header.origin === 'subagent' || forms.require(agent.id).session !== agent.session) {
          throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
        }
        const target = args.target.trim()
        if (!target || target.length > 128) return JSON.stringify({ state: 'unknown' })
        const lease = forms.require(agent.id)
        if (previewEnabled) {
          const previews = await lookup.previewTargets(target)
          forms.browser(agent.id, lease.credential)
          if (previews && previews.length > 1) return JSON.stringify({ state: 'ambiguous', candidates: previews.map(item => item.title) })
          const [preview] = previews ?? []
          if (preview) return JSON.stringify({ state: 'preview_ready', object: preview.title, open_form: 'business_open_dynamic_create',
            operation_id: preview.operationId, fields: preview.fields.map(item => item.key),
            required: preview.fields.filter(item => item.required).map(item => item.key), field_guide: preview.fields })
          const discovered = await lookup.findCreate(target, lang)
          forms.browser(agent.id, lease.credential)
          return JSON.stringify(discovered)
        }
        const actions = await lookup.dynamicTargets(target)
        forms.browser(agent.id, lease.credential)
        if (actions && actions.length > 1) {
          const choices = actions.map((action) => {
            const scope = action.path.includes('/projects/{code}/') ? localized(lang, '指定项目下的', 'Under the specified project: ')
              : action.pathParams?.length
                ? localized(lang, `需指定 ${action.pathParams.map(param => param.name).join('、')} 的`, `Requires ${action.pathParams.map(param => param.name).join(', ')}: `)
                : localized(lang, '通用', 'General: ')
            return { label: scope + action.title, operation_id: action.operationId, path_parameters: action.pathParams ?? [] }
          })
          return JSON.stringify({ state: 'ambiguous', candidates: choices.map(item => item.label), choices })
        }
        const [action] = actions ?? []
        if (action) {
          const result = await checkActionAccess(forms, lease, access, action.permission)
          if (result !== 'permission_granted') return JSON.stringify({ state: result, object: action.title })
          return JSON.stringify({ state: 'form_ready', object: action.title, open_form: 'business_open_dynamic_create',
            operation_id: action.operationId, path_parameters: action.pathParams ?? [], fields: action.fields.map(item => item.key),
            required: action.fields.filter(item => item.required).map(item => item.key), field_guide: action.fields })
        }
        const discovered = await lookup.findCreate(target, lang)
        forms.browser(agent.id, lease.credential)
        return JSON.stringify(discovered)
      },
    }),
    defineTool({
      name: 'business_find_service_operations',
      description: t(
        '按业务关键词或 HTTP 方法查询云端服务目录，例如“项目 POST”。结果为接口文档，实际办理能力与员工权限需要分别核实。',
        'Query the cloud service catalog by business keyword or HTTP method, for example "project POST". Results are API documentation; actual handling capability and employee permission must be verified separately.'),
      parameters: { query: { type: 'string', required: true }, offset: { type: 'integer' }, limit: { type: 'integer' } },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      async execute(args, exec) {
        const lang = hostLanguage(ctx)
        const agent = exec.agent
        if (!agent || agent.session.header.origin === 'subagent' || forms.require(agent.id).session !== agent.session) {
          throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
        }
        const query = args.query.trim()
        if (!query || query.length > 128) throw new Error(localized(lang, '请提供具体业务关键词', 'Provide a concrete business keyword'))
        const lease = forms.require(agent.id)
        const result = await lookup.search(query, args.offset, args.limit)
        forms.browser(agent.id, lease.credential)
        if (!result.operations) return JSON.stringify(result)
        const operations = await Promise.all(result.operations.map(async ({ permission, ...summary }) => {
          if (enterpriseRead(summary.path, summary.method)) return { ...summary, permission_state: 'authenticated_tenant_read',
            analysis_tool: 'yuanshu_business_data',
            notice: localized(lang, '企业只读分析，非新增表单；身份与租户业务绑定由后台验证。',
              'Enterprise read-only analysis, not a create form; identity and tenant binding are verified by the backend.') }
          const workflow = summary.path === projectDeletePath && summary.method === 'DELETE'
            && summary.render === 'confirm' && summary.action === 'delete'
            ? { batch_review: localized(lang,
              '权限通过后，按当前租户、登录人及请求日期通过已授权只读查询取得全部匹配项目编码。将编码列表作为 record_ids、changes 为空对象，调用 business_open_record_change。多个项目共用一次人工确认，宿主逐项提交。',
              'After permission passes, obtain all matching project codes through authorized read-only queries within the current tenant, signed-in employee, and request date. Pass the code list as record_ids with changes as an empty object and call business_open_record_change. Multiple projects share one manual confirmation, and the host submits them one by one.') } : {}
          return { ...summary, ...workflow,
            permission_state: await checkActionAccess(forms, lease, access, permission) }
        }))
        return JSON.stringify({ ...result, operations })
      },
    }),
    defineTool({
      name: 'business_open_dynamic_create',
      description: t(
        '用能力查询返回的 operation_id 和字段打开新增复核表单。只预填，不执行保存。',
        'Open the create review form with the operation_id and fields returned by capability queries. Prefills only and does not save.'),
      parameters: { operation_id: { type: 'string', required: true },
        content: { type: 'object', required: true, additionalProperties: true },
        path_params: { type: 'object', additionalProperties: true } },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      async execute(args, exec) {
        const lang = hostLanguage(ctx)
        const agent = exec.agent
        if (!agent || agent.session.header.origin === 'subagent') {
          throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
        }
        const lease = forms.require(agent.id)
        if (lease.session !== agent.session) {
          throw new Error(localized(lang, '需要已绑定企业账号的工作台会话', 'A workbench session bound to an enterprise account is required'))
        }
        if (previewEnabled) {
          const preview = await lookup.previewOperation(args.operation_id)
          forms.browser(agent.id, lease.credential)
          if (!preview) throw new Error(localized(lang, '此接口未提供可预览的表单字段', 'This API does not provide previewable form fields'))
          if (dynamic.pending(agent.id)) return localized(lang, '当前会话已有一张待核对表单。', 'This session already has a form awaiting review.')
          dynamic.openPreview(agent.id, preview, args.content)
          return localized(lang, '已打开联调预览，确认只模拟保存，不会写入后台。', 'Integration preview opened; confirmation only simulates saving and does not write to the backend.')
        }
        const action = await lookup.dynamicOperation(args.operation_id)
        const result = await checkActionAccess(forms, lease, access, action?.permission)
        if (result !== 'permission_granted') throw createAccessError(result)
        if (!action) throw new Error(localized(lang, '登记动作暂不可用', 'The registration action is temporarily unavailable'))
        if (dynamic.pending(agent.id)) return localized(lang, '当前会话已有一张待核对表单。', 'This session already has a form awaiting review.')
        dynamic.open(agent.id, action, args.content, args.path_params)
        return localized(lang, '已打开业务复核表单，等待本人核对和保存。', 'Business review form opened, waiting for the employee to review and save.')
      },
    }),
    defineTool({
      name: 'business_describe_service_operation',
      description: t(
        'Inspect one exact operationId from the live service catalog. Reports declared parameters, supported request fields, permission and concrete form limitations. Documentation is not authorization or execution.',
        'Inspect one exact operationId from the live service catalog. Reports declared parameters, supported request fields, permission and concrete form limitations. Documentation is not authorization or execution.'),
      parameters: { operation_id: { type: 'string', required: true } },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      async execute(args, exec) {
        const lang = hostLanguage(ctx)
        const agent = exec.agent
        if (!agent || agent.session.header.origin === 'subagent') throw new Error(localized(lang, '需要已绑定主会话', 'A bound main session is required'))
        const lease = forms.require(agent.id)
        if (lease.session !== agent.session) throw new Error(localized(lang, '会话归属不一致', 'Session ownership mismatch'))
        const operation = await lookup.operation(args.operation_id)
        if (!operation) return JSON.stringify({ state: 'not_found_or_catalog_unavailable' })
        const analysis = enterpriseRead(operation.path, operation.method)
        const permission = analysis ? 'authenticated_tenant_read' : await checkActionAccess(forms, lease, access, operation.permission)
        const create = await lookup.dynamicOperation(args.operation_id)
        const fields = await lookup.operationFields(args.operation_id)
        return JSON.stringify({ ...operation, permission_state: permission, fields: fields ?? [],
          create_form_supported: Boolean(create), ...(analysis ? { analysis_tool: 'yuanshu_business_data', read_only: true } : {}),
          limitations: [...(!analysis && !operation.permission ? ['permission_mapping_missing'] : []),
            ...(operation.params === undefined ? ['unsupported_or_missing_parameters'] : []),
            ...(fields?.some(def => def.unsupported) ? ['unsupported_fields_present'] : []),
            ...(!analysis && !create && operation.method === 'POST' ? ['create_contract_or_request_or_receipt_not_supported'] : [])] })
      },
    }),
  ]
}

/** 注册从云端目录发现的业务登记表单；客户端不得替另一会话读取或关闭。 */
export function registerEquipmentIntake(ctx: Context, forms: BusinessForms, skills: {
  readonly create: string
  readonly edit: string
  readonly delete: string
  readonly capabilities: string
}, api: string, access?: EmployeeAccessStore) {
  const lifetime = new AbortController()
  const previewEnabled = process.env.DSH_YUANSHU_FORM_PREVIEW === '1'
  const catalogStore = new CapabilityCatalogStore()
  const lookup = createSwaggerLookup(api, lifetime.signal, previewEnabled, catalogStore)
  ctx.effect(() => () => { lifetime.abort(); catalogStore.close() }, 'yuanshu: close Swagger create discovery')
  registerSwaggerLogin(ctx, lookup)
  registerBatchImports(ctx, forms, lookup, api, access)
  const dynamic = createDynamicRegistry(forms, lookup, api, lifetime.signal, access, previewEnabled)
  const changes = createRecordChangeRegistry(forms, lookup, api, access)
  registerBusinessRecordSkills(ctx, skills)
  registerRecordChangeTools(ctx, forms, changes)
  registerDeleteReviewGuidance(ctx)
  registerLocalizedTools(ctx, language => businessIntakeTools(ctx, forms, lookup, dynamic, previewEnabled, access, language)
    .map(tool => ctx.tools.register(tool)))
  return { ...dynamic, changes, lookup }
}
