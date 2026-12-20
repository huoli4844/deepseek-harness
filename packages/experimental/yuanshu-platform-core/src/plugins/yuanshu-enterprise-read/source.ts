/** 企业只读传输：精确限定八项协议、校验目录和当前租约，授权由后台认证及租户绑定确认。 */
import type { BusinessForms, FormLease } from '../yuanshu-business-forms/index.ts'
import type { createSwaggerLookup } from '../yuanshu-equipment-intake/swagger-create-catalog.ts'
import { enterpriseRead, ENTERPRISE_BASE, ENTERPRISE_QUERY } from '../../business-forms/enterprise-read-policy.ts'
import { field } from '../../business-forms/model.ts'
import { buildApiUrl } from '../../api-catalog/query.ts'
import { parseEnterpriseJson } from './json.ts'
import { validateEnterpriseQuery } from './query.ts'
import { localized, type HostLanguage } from '../../host-locale.ts'

/** 仅在宿主使用企业分析接口；不保存业务响应、不回退旧接口或其他身份。 */
export class EnterpriseReadSource {
  constructor(private readonly forms: BusinessForms, private readonly api: string,
    private readonly lookup: ReturnType<typeof createSwaggerLookup>, private readonly request: typeof fetch = fetch) {}
  /** 实时目录必须声明准确方法路径，缺少菜单权限码不构成读取拒绝。 */
  async read(lease: FormLease, path: string, params: Readonly<Record<string, string>>, signal: AbortSignal,
    language: HostLanguage = 'zh'): Promise<unknown> {
    if (!enterpriseRead(path)) {
      throw new Error(localized(language, '不属于企业分析只读入口', 'Not part of the enterprise read-only analysis entry'))
    }
    const entry = (await this.lookup.reads())?.find(item => item.path === path)
    if (!entry) {
      throw new Error(localized(language, '当前云端目录尚未提供企业读取能力', 'The current cloud catalog does not yet provide the enterprise read capability'))
    }
    const built = buildApiUrl(entry, params, language), url = new URL(built.path, this.api)
    for (const [key, value] of built.query) url.searchParams.set(key, value)
    return this.send(lease, url, signal, undefined, language)
  }
  private async send(lease: FormLease, url: URL, signal: AbortSignal, body?: object, language: HostLanguage = 'zh'): Promise<unknown> {
    this.forms.browser(lease.session.id, lease.credential)
    const response = await this.request(url, { method: body ? 'POST' : 'GET', redirect: 'error', cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
      headers: { authorization: lease.credential.authorization, 'X-Active-Tenant': lease.credential.tenant,
        accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) })
    const raw = await response.text()
    this.forms.browser(lease.session.id, lease.credential)
    if (new TextEncoder().encode(raw).byteLength > 8 * 1024 * 1024) {
      throw new Error(localized(language, '企业读取结果过大，请缩小范围', 'Enterprise read result is too large; narrow the scope'))
    }
    const value = parseEnterpriseJson(raw)
    if (!response.ok || field(value, 'code') !== 200 || field(value, 'data') === undefined) {
      const message = field(value, 'message')
      const detail = typeof message === 'string' && message.length <= 300
        && !/[<>\p{Cc}]|https?:\/\/|\bbearer\b|\bSQLSTATE\b/iu.test(message) ? message : ''
      throw new Error(localized(language,
        `企业读取失败（HTTP ${response.status}）：${detail || '请核对部署、身份及租户业务绑定'}；未回退旧接口`,
        `Enterprise read failed (HTTP ${response.status}): ${detail || 'check deployment, identity, and tenant business binding'}; did not fall back to legacy APIs`))
    }
    return field(value, 'data')
  }
  /** 查询全部表目录；不受图谱覆盖范围限制。 */
  async tables(lease: FormLease, signal: AbortSignal, language: HostLanguage = 'zh') {
    const data = await this.read(lease, ENTERPRISE_BASE + '/business-data/tables', {}, signal, language)
    if (field(data, 'mode') !== 'enterprise_global_read') {
      throw new Error(localized(language, '目标后台未采用企业全局读取协议', 'The target backend does not use the enterprise global read protocol'))
    }
    return data
  }
  /** 每次查询前核对实时结构，禁止凭历史字段或模型猜测。 */
  async describe(lease: FormLease, table: string, signal: AbortSignal, language: HostLanguage = 'zh') {
    const data = await this.read(lease, ENTERPRISE_BASE + '/business-data/tables/{table}', { table }, signal, language)
    if (field(data, 'mode') !== 'enterprise_global_read') {
      throw new Error(localized(language, '表结构读取协议不匹配', 'Table schema read protocol mismatch'))
    }
    return data
  }
  /** 唯一允许的只读 POST；查询结果保留分页语义，不冒充企业总数。 */
  async query(lease: FormLease, input: unknown, signal: AbortSignal, language: HostLanguage = 'zh') {
    const table = field(input, 'table')
    if (typeof table !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/u.test(table)) {
      throw new Error(localized(language, '业务表名无效', 'Invalid business table name'))
    }
    const document = await this.lookup.document()
    if (field(field(field(document, 'paths'), ENTERPRISE_QUERY), 'post') === undefined) {
      throw new Error(localized(language, '云端目录缺少企业只读查询入口', 'The cloud catalog lacks the enterprise read-only query entry'))
    }
    const metadata = await this.describe(lease, table, signal, language)
    const query = validateEnterpriseQuery(input, metadata, language)
    if (new TextEncoder().encode(JSON.stringify(query)).byteLength > 128 * 1024) {
      throw new Error(localized(language, '查询条件超过请求预算', 'Query conditions exceed the request budget'))
    }
    const data = await this.send(lease, new URL(ENTERPRISE_QUERY, this.api), signal, query, language)
    const rows = field(data, 'rows'), more = field(data, 'has_more'), next = field(data, 'next_offset')
    if (field(data, 'mode') !== 'enterprise_global_read' || field(data, 'table') !== table || !Array.isArray(rows)
      || field(data, 'returned_rows') !== rows.length || field(data, 'offset') !== query.offset
      || rows.length > query.limit || typeof more !== 'boolean' || typeof next !== 'number' || !Number.isSafeInteger(next)
      || next < query.offset || more && (next <= query.offset || !rows.length)) {
      throw new Error(localized(language, '查询分页或协议不完整，不能作为完整数据', 'Query pagination or protocol is incomplete and cannot be treated as complete data'))
    }
    return { data, source: { table, query, checked_at: new Date().toISOString() },
      notice: localized(language,
        'returned_rows仅为当前页。统计优先聚合，分组也需翻页；多次查询不是共享快照。默认包含软删除，币种/单位/含税口径需核实。金额及大整数保留原始文本。',
        'returned_rows covers only the current page. Prefer aggregation for statistics; grouped queries also require pagination; multiple queries are not a shared snapshot. Soft-deleted rows are included by default, and currency, unit, and tax-inclusion definitions must be verified. Amounts and large integers keep their original text.') }
  }
}
