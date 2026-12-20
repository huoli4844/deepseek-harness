/** 本体流程数据层：从宿主持有路由读取插件内置流程文件并校验结构；不访问业务数据库。 */
import type { OntologyFlow, OntologyFlowEdge, OntologyFlowNode } from './model.ts'
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'
import { ontologyTextTranslator } from './ontology-i18n.ts'

const ROUTE = '/yuanshu-hangyu/ontology-flows'

/** 本体流程加载失败的可翻译类别。 */
export type OntologyFlowLoadErrorCode = 'login-required' | 'http-error' | 'invalid-response'

/**
 * 携带失败类别的本体流程错误，界面可按当前语言重现消息。
 */
export class OntologyFlowLoadError extends Error {
  /** 失败类别。 */
  readonly code: OntologyFlowLoadErrorCode
  /** HTTP 失败时的响应状态码。 */
  readonly status?: number | undefined

  /**
   * @param code - 失败类别。
   * @param status - HTTP 失败时的响应状态码。
   * @param t - 文案翻译函数；省略时使用中文默认文案。
   */
  constructor(code: OntologyFlowLoadErrorCode, status?: number, t: SessionPanelText = defaultSessionPanelText) {
    super(messageOf(code, status, t))
    this.name = 'OntologyFlowLoadError'
    this.code = code
    this.status = status
  }
}

function messageOf(code: OntologyFlowLoadErrorCode, status: number | undefined, t: SessionPanelText): string {
  if (code === 'login-required') return t('ontologyFlow.loginRequired')
  if (code === 'http-error') return t('ontologyFlow.httpError', { status: status ?? 0 })
  return t('ontologyFlow.invalidResponse')
}

/**
 * 按当前语言解析本体流程错误消息；非本模块错误保留原始消息。
 * @param error - 加载或解析过程中抛出的错误。
 * @param t - 文案翻译函数。
 * @returns 可展示的错误消息。
 */
export function ontologyFlowErrorMessage(error: unknown, t: SessionPanelText): string {
  if (error instanceof OntologyFlowLoadError) return messageOf(error.code, error.status, t)
  if (error instanceof Error) return error.message
  return t('ontologyFlow.loadFailed')
}

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('workbench-client-token')
  return token === null || token === '' ? {} : { authorization: `Bearer ${token}` }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

function numeric(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function identifier(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function parseNode(
  value: unknown, t: SessionPanelText, translate: (value: string) => string,
): OntologyFlowNode | undefined {
  if (!isRecord(value)) return undefined
  const id = identifier(value.id)
  const rawName = text(value.name)
  const x = numeric(value.x)
  const y = numeric(value.y)
  if (id === undefined || rawName === undefined || x === undefined || y === undefined) return undefined
  const name = translate(rawName)
  const total = numeric(value.total)
  const rawSubtitle = text(value.subtitle)
  const subtitle = rawSubtitle === undefined
    ? (total === undefined ? undefined : t('ontologyFlow.totalCount', { total }))
    : translate(rawSubtitle)
  const rawCaption = text(value.caption)
  const caption = rawCaption === undefined ? undefined : translate(rawCaption)
  const rawDescription = text(value.description)
  const description = rawDescription === undefined ? undefined : translate(rawDescription)
  const apiName = text(value.apiName)
  const path = text(value.path)
  return {
    id, name, x, y,
    tables: Array.isArray(value.tables)
      ? value.tables.map(text).filter((item): item is string => item !== undefined).map(translate) : [],
    ...(caption === undefined ? {} : { caption }),
    ...(description === undefined ? {} : { description }),
    ...(subtitle === undefined ? {} : { subtitle }),
    ...(apiName === undefined ? {} : { apiName }),
    ...(path === undefined ? {} : { path }),
  }
}

function parseEdge(
  value: unknown, ids: ReadonlySet<string>, byApi: ReadonlyMap<string, string>, translate: (value: string) => string,
): OntologyFlowEdge | undefined {
  if (!isRecord(value)) return undefined
  const rawSource = identifier(value.source) ?? identifier(value.sourceKey)
  const rawTarget = identifier(value.target) ?? identifier(value.targetKey)
  const source = rawSource === undefined ? undefined : ids.has(rawSource) ? rawSource : byApi.get(rawSource)
  const target = rawTarget === undefined ? undefined : ids.has(rawTarget) ? rawTarget : byApi.get(rawTarget)
  if (source === undefined || target === undefined) return undefined
  const rawLabel = text(value.displayName) ?? text(value.apiName)
  return { source, target, label: rawLabel === undefined ? '' : translate(rawLabel) }
}

/**
 * 解析宿主返回的本体流程响应；跳过结构不完整的流程或关系。
 * @param payload - 宿主路由返回的 JSON 数据。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 通过结构校验的本体流程列表。
 */
export function parseOntologyFlows(
  payload: unknown, t: SessionPanelText = defaultSessionPanelText,
  translate: (value: string) => string = value => value,
): readonly OntologyFlow[] {
  if (!isRecord(payload) || !Array.isArray(payload.flows)) throw new OntologyFlowLoadError('invalid-response', undefined, t)
  const flows: OntologyFlow[] = []
  for (const raw of payload.flows) {
    if (!isRecord(raw) || !Array.isArray(raw.nodes)) continue
    const rawTitle = text(raw.title)
    if (rawTitle === undefined) continue
    const title = translate(rawTitle)
    const nodes = raw.nodes.map(node => parseNode(node, t, translate))
      .filter((node): node is OntologyFlowNode => node !== undefined)
    const ids = new Set(nodes.map(node => node.id))
    if (nodes.length === 0 || ids.size !== nodes.length) continue
    const byApi = new Map(nodes.flatMap(node => node.apiName === undefined ? [] : [[node.apiName, node.id] as const]))
    const edges = (Array.isArray(raw.relations) ? raw.relations : [])
      .map(edge => parseEdge(edge, ids, byApi, translate))
      .filter((edge): edge is OntologyFlowEdge => edge !== undefined)
    const focusKey = identifier(raw.focusKey)
    flows.push({ title, ...(focusKey === undefined ? {} : { focusKey }), nodes, edges })
  }
  return flows
}

/**
 * 读取宿主内置的本体流程文件。
 * @param signal - 请求取消信号。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 已校验的本体流程列表。
 */
export async function loadOntologyFlows(
  signal?: AbortSignal, t: SessionPanelText = defaultSessionPanelText, translate = ontologyTextTranslator(''),
): Promise<readonly OntologyFlow[]> {
  const response = await fetch(ROUTE, { signal: signal ?? null, cache: 'no-store', headers: authHeaders() })
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new OntologyFlowLoadError('login-required', response.status, t)
    throw new OntologyFlowLoadError('http-error', response.status, t)
  }
  return parseOntologyFlows(await response.json(), t, translate)
}
