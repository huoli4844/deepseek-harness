/** 流程引导数据层：只调用当前目录声明且获授权的读取能力，不执行写入或依赖 React。 */
import { FlowEvidenceSource } from './evidence-source.ts'
import type { EmployeeAccessStore } from '../../employee-access.ts'
import type { BusinessForms, FormLease } from '../yuanshu-business-forms/index.ts'
import type { createSwaggerLookup } from '../yuanshu-equipment-intake/swagger-create-catalog.ts'
import { EnterpriseReadSource } from '../yuanshu-enterprise-read/source.ts'
import { ENTERPRISE_BASE } from '../../business-forms/enterprise-read-policy.ts'
import { field } from '../../business-forms/model.ts'
import { array, bindingFor, nodeMatches, projectContext } from './viewmodel.ts'
import type { BusinessSuccess, FlowBinding, GuideResult } from './model.ts'
const base = ENTERPRISE_BASE + '/business-flows'
/** 经过目录与租约双重校验的只读流程数据源。 */
export class FlowGuideSource {
  readonly enterprise: EnterpriseReadSource
  private readonly evidenceSource: FlowEvidenceSource
  constructor(forms: BusinessForms, api: string,
    lookup: ReturnType<typeof createSwaggerLookup>, access?: EmployeeAccessStore,
    request: typeof fetch = fetch) {
    this.enterprise = new EnterpriseReadSource(forms, api, lookup, request)
    this.evidenceSource = new FlowEvidenceSource(forms, api, lookup, access, request)
  }
  /** 每次读取重新核对身份、目录、读取权限和服务端结果。 */
  async read(lease: FormLease, path: string, params: Readonly<Record<string, string>>, signal: AbortSignal): Promise<unknown> {
    return this.enterprise.read(lease, path, params, signal)
  }
  /** 目录只返回摘要；全图与节点详情由调用方按需读取。 */
  list(lease: FormLease, q: string, signal: AbortSignal) { return this.read(lease, base, q ? { q } : {}, signal) }
  /** 当前发布流程定义。 */
  flow(lease: FormLease, key: string, signal: AbortSignal) { return this.read(lease, base + '/{key}', { key }, signal) }
  /** 使用查询参数读取包含斜线的原始节点键。 */
  node(lease: FormLease, key: string, nodeKey: string, signal: AbortSignal) {
    return this.read(lease, base + '/{key}/nodes', { key, node_key: nodeKey }, signal)
  }
  /** 补充节点原查询能力和权限，使上下文未知时仍可继续核对事实。 */
  async nodeWithEvidence(lease: FormLease, key: string, nodeKey: string, signal: AbortSignal) {
    const detail = await this.node(lease, key, nodeKey, signal)
    return { detail, queries: await this.evidenceSource.options(lease, detail).catch(() => []),
      analysis: { tool: 'yuanshu_business_data', tables: field(field(detail, 'node'), 'tables'),
        notice: '分析优先describe与query；capabilities为空或canNavigate=false不限制企业分析，原业务办理权限不变。' } }
  }
  /** 重新读取节点并校验其关联查询，单次只读获取原业务证据。 */
  async evidence(lease: FormLease, key: string, nodeKey: string, path: string, params: unknown, signal: AbortSignal) {
    const detail = await this.node(lease, key, nodeKey, signal)
    return { flowKey: key, nodeKey, revision: field(detail, 'revision'),
      ...await this.evidenceSource.query(lease, detail, path, params, signal) }
  }
  /** 具体目标的实时证据，不把空记录解释为不存在。 */
  async context(lease: FormLease, key: string, params: Readonly<Record<string, string>>, signal: AbortSignal): Promise<GuideResult> {
    return projectContext(key, await this.read(lease, base + '/{key}/context', { ...params, key }, signal))
  }
  /** 有界发现成功动作对应节点；候选超出范围或多解时明确返回歧义。 */
  async discover(lease: FormLease, event: BusinessSuccess, signal: AbortSignal, preferredFlow?: string): Promise<readonly FlowBinding[]> {
    const directory = await this.list(lease, '', signal)
    const items = array(field(directory, 'items'))
    const matches: FlowBinding[] = []
    let inspected = 0, nodeReads = 0
    for (const item of items) {
      const key = field(item, 'key')
      if (typeof key !== 'string' || preferredFlow && key !== preferredFlow) continue
      if (++inspected > 16) throw new Error('流程目录超过自动定位范围，请选择具体流程')
      const data = await this.flow(lease, key, signal)
      for (const node of array(field(field(data, 'catalog'), 'nodes')).filter(node => nodeMatches(node, event.title))) {
        const nodeKey = field(node, 'key')
        if (typeof nodeKey !== 'string') continue
        if (matches.length >= 8) throw new Error('匹配多个流程，请选择本次办理的流程')
        if (++nodeReads > 24) throw new Error('节点候选超过自动核对范围，请选择具体流程环节')
        const detail = await this.node(lease, key, nodeKey, signal)
        const revision = field(field(data, 'catalog'), 'revision')
        if (revision !== undefined && revision !== field(detail, 'revision')) throw new Error('流程版本发生变化，请重新核对')
        const binding = bindingFor(key, detail, event)
        if (binding) matches.push(binding)
      }
    }
    return matches
  }
  /** 仅当身份是单一表的数字主键时自动读取上下文，其他情况要求补充目标。 */
  async afterSuccess(lease: FormLease, event: BusinessSuccess, signal: AbortSignal,
    remembered?: FlowBinding, preferredFlow?: string): Promise<GuideResult> {
    const bindings = remembered ? [remembered] : await this.discover(lease, event, signal, preferredFlow)
    if (bindings.length !== 1) return { state: bindings.length ? 'ambiguous' : 'unknown',
      candidates: bindings, reason: '尚不能唯一确定本次业务流程，请选择流程或核对对应环节。' }
    const binding = bindings[0]
    if (!binding) throw new Error('流程匹配结果缺失')
    if (binding.tables.length !== 1 || event.receiptField !== 'id' || !/^[1-9]\d*$/u.test(event.recordId)) {
      return { ...projectContext(binding.flowKey, { observation: 'unknown', nextSteps: binding.suggestions ?? [] }),
        nodeKey: binding.nodeKey,
        reason: '保存成功，但回执无法唯一确定上下文所需的单据类型和主键，请先查询原单据。' }
    }
    const table = binding.tables[0]
    if (!table) throw new Error('单据类型缺失')
    const context = await this.context(lease, binding.flowKey, { document_type: table, document_id: event.recordId, depth: '1' }, signal)
    if (binding.revision !== undefined && context.revision !== binding.revision) throw new Error('流程版本发生变化，请重新核对')
    return { ...context, nodeKey: binding.nodeKey, recordId: event.recordId }
  }
}
