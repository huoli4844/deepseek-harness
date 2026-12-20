/** 原业务证据读取：仅执行节点正式关联且当前目录授权的 GET，不试提交、不推断业务规则。 */
import type { EmployeeAccessStore } from '../../employee-access.ts'
import type { BusinessForms, FormLease } from '../yuanshu-business-forms/index.ts'
import type { createSwaggerLookup } from '../yuanshu-equipment-intake/swagger-create-catalog.ts'
import { checkActionAccess } from '../yuanshu-equipment-intake/action-access.ts'
import { queryApi } from '../../api-catalog/query.ts'
import { field } from '../../business-forms/model.ts'
import { array } from './viewmodel.ts'
import { localized, type HostLanguage } from '../../host-locale.ts'

/** 将输入限制为目录可验证的标量参数，禁止凭据和任意请求头透传。 */
export function evidenceParams(value: unknown, language: HostLanguage = 'zh'): Readonly<Record<string, string>> {
  if (value === undefined) return {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(localized(language, '查询条件必须是参数对象', 'Query conditions must be a parameter object'))
  }
  const params: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') {
      throw new Error(localized(language, '查询条件仅支持文本、数字或布尔值', 'Query conditions support only text, numbers, or booleans'))
    }
    if (String(raw).length > 1000 || /[\p{Cc}]/u.test(String(raw))) {
      throw new Error(localized(language, '查询条件过长或格式无效', 'Query condition is too long or invalid'))
    }
    params[key] = String(raw)
  }
  return params
}

/** 节点与当前服务目录的交叉核对；不把能力发现当作执行资格。 */
export class FlowEvidenceSource {
  constructor(private readonly forms: BusinessForms, private readonly api: string,
    private readonly lookup: ReturnType<typeof createSwaggerLookup>, private readonly access?: EmployeeAccessStore,
    private readonly request: typeof fetch = fetch) {}
  /** 返回节点允许发现的 GET 参数和实际读取权限，模型据此按需组织查询。 */
  async options(lease: FormLease, node: unknown, language: HostLanguage = 'zh') {
    const reads = await this.lookup.reads()
    const capabilities = array(field(node, 'capabilities')).filter(item => field(item, 'method') === 'GET' && field(item, 'readOnly') === true)
    if (capabilities.length > 40) {
      throw new Error(localized(language, '节点查询能力过多，请缩小业务环节', 'The node has too many query capabilities; narrow the business stage'))
    }
    const options = []
    for (const capability of capabilities) {
      const path = field(capability, 'path'), entry = reads?.find(item => item.path === path)
      const permission = entry ? await checkActionAccess(this.forms, lease, this.access, entry.permission) : 'permission_unverified'
      options.push({ path, state: entry ? 'discovered' : 'catalog_missing', permission_state: permission,
        ...(entry ? { operation_id: entry.operationId, summary: entry.summary, params: entry.params } : {}) })
    }
    this.forms.browser(lease.session.id, lease.credential)
    return options
  }
  /** 读取选定原业务接口；参数来自正式定义与已核实目标，不允许借图谱调用任意地址。 */
  async query(lease: FormLease, node: unknown, path: string, params: unknown, signal: AbortSignal, language: HostLanguage = 'zh') {
    const capability = array(field(node, 'capabilities')).find(item => field(item, 'method') === 'GET'
      && field(item, 'readOnly') === true && field(item, 'path') === path)
    if (!capability) {
      throw new Error(localized(language, '该查询不属于当前节点的只读能力，请先核对节点或使用授权目录检索',
        'This query is not a read-only capability of the current node; verify the node first or search the authorized catalog'))
    }
    const entry = (await this.lookup.reads())?.find(item => item.path === path)
    if (!entry || await checkActionAccess(this.forms, lease, this.access, entry.permission) !== 'permission_granted') {
      throw new Error(localized(language, '当前原业务读取能力缺失、权限被拒绝或无法核实',
        'The original business read capability is missing, permission was denied, or it cannot be verified'))
    }
    this.forms.browser(lease.session.id, lease.credential)
    const input = evidenceParams(params, language)
    const result = await queryApi({ api: this.api, entry, params: input, limit: 20,
      credential: lease.credential, signal, request: this.request, language })
    this.forms.browser(lease.session.id, lease.credential)
    return { source: { operation_id: entry.operationId, path, params: input, checked_at: new Date().toISOString() },
      evidence_json: result, notice: localized(language,
        '这是本次原业务查询结果，需核对目标、筛选、分页与裁剪范围。缺少完整证据不能断言不存在、整链完成或最终允许执行。',
        'This is the original business query result for this call; verify the target, filters, pagination, and truncation scope. Missing complete evidence cannot prove nonexistence, full-chain completion, or final permission to execute.') }
  }
}
