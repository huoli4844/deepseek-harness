/** 单条记录变更宿主：定位目标、隔离会话，人工确认后才发送编辑或删除请求。 */
import { publishBusinessSuccess } from '../yuanshu-business-flow-guide/success-events.ts'
import { bindOperationPath, parsePathValues } from '../../business-forms/operation-path.ts'
import { randomUUID } from 'node:crypto'
import { dynamicPayload, type DynamicField } from '../../business-forms/dynamic-record.ts'
import { field } from '../../business-forms/model.ts'
import { batchDeleteSurface, type RecordChangeDraft } from '../../business-forms/record-change.ts'
import { ReportRequestError, type Credential } from '../yuanshu-work-records/index.ts'
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { EmployeeAccessStore } from '../../employee-access.ts'
import { checkActionAccess } from './action-access.ts'
import type { createSwaggerLookup } from './swagger-create-catalog.ts'

import { projectDeletePath, parseProjectPreview } from './project-delete-preview.ts'

type Lookup = ReturnType<typeof createSwaggerLookup>
type Operation = NonNullable<Awaited<ReturnType<Lookup['operation']>>>
interface Entry {
  draft: RecordChangeDraft
  readonly action: Operation
  readonly list: Operation
  readonly recordId: number | string
  readonly pathValues: Readonly<Record<string, string>>
  readonly listPath: string
  readonly snapshot: string
  readonly at: number
  readonly previewToken?: string
  writing: boolean
}
const pathPattern = /^\/api\/v1(?:\/(?:[\w-]+|\{[\w-]+\}))+\/\{id\}$/u
const definiteRejection = new Set([400, 401, 403, 404, 409, 412, 422, 429])

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function success(body: unknown): boolean {
  const code = field(body, 'code')
  return field(body, 'success') !== false && (code === undefined || code === 0 || code === 200 || code === 201
    || code === '0' || code === '200' || code === '201')
}

async function call(api: string, path: string, method: string, credential: Credential, signal: AbortSignal,
  payload?: object): Promise<unknown> {
  const response = await fetch(new URL(path, api), { method, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    headers: { authorization: credential.authorization, 'X-Active-Tenant': credential.tenant,
      ...(payload ? { 'content-type': 'application/json' } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  })
  if (!response.ok) throw new ReportRequestError(response.status)
  if (response.status === 204) return null
  const body: unknown = await response.json()
  if (!success(body)) {
    const code = Number(field(body, 'code'))
    throw new ReportRequestError(definiteRejection.has(code) ? code : 502)
  }
  return body
}

/** 逐页查找指定 ID，必须恰好找到一条；接口没有详情路由时仍能核对目标。 */
async function findRecords(api: string, path: string, ids: readonly string[], credential: Credential,
  signal: AbortSignal): Promise<Record<string, unknown>[]> {
  const wanted = new Set(ids), found = new Map<string, Record<string, unknown>>()
  let seen = 0
  for (let page = 1; page <= 100; page += 1) {
    const separator = path.includes('?') ? '&' : '?'
    const body = await call(api, `${path}${separator}page=${page}&page_size=200`, 'GET', credential, signal)
    const data = field(body, 'data'), rows = field(data, 'items') ?? field(data, 'list')
    if (!Array.isArray(rows)) throw new ReportRequestError(502)
    for (const item of rows) {
      if (record(item) && wanted.has(String(item.id))) {
        if (found.has(String(item.id))) throw new ReportRequestError(409)
        found.set(String(item.id), item)
      }
    }
    seen += rows.length
    const total = field(data, 'total')
    if (rows.length === 0 || (typeof total === 'number' && seen >= total)) {
      return ids.map((id) => {
        const row = found.get(id)
        if (!row) throw new ReportRequestError(404)
        return row
      })
    }
  }
  throw new ReportRequestError(409)
}

function targetLabel(value: Record<string, unknown>, id: number | string): string {
  const name = typeof value.name === 'string' ? value.name.trim() : ''
  const code = typeof value.code === 'string' ? value.code.trim() : ''
  return [name, code, `ID ${id}`].filter(Boolean).join(' · ').slice(0, 300)
}

function existingContent(fields: readonly DynamicField[], value: Record<string, unknown>,
  changes: unknown): Record<string, string> {
  const input = record(changes) ? changes : {}
  if (Object.keys(input).some(key => !fields.some(def => def.key === key))) throw new ReportRequestError(400)
  const result: Record<string, string> = {}
  for (const def of fields) {
    const current = value[def.key]
    const changed = input[def.key]
    if (changed !== undefined && typeof changed !== 'string') throw new ReportRequestError(400)
    const selected = changed ?? current
    if (typeof selected === 'string' || typeof selected === 'number' || typeof selected === 'boolean') result[def.key] = String(selected)
  }
  return result
}

/** 编辑允许清空选填文本；其他类型的清空语义未声明时拒绝提交。 */
function editPayload(fields: readonly DynamicField[], content: unknown,
  original: Readonly<Record<string, string>>) {
  const converted = dynamicPayload(fields, content)
  const invalid = [...converted.invalid]
  const payload: Record<string, string | number | boolean> = { ...converted.payload }
  for (const def of fields) {
    if (field(content, def.key) !== '' || original[def.key] === undefined || original[def.key] === '') continue
    if (def.type === 'string' && !def.required) payload[def.key] = ''
    else invalid.push(def.key)
  }
  return { invalid, payload }
}

/** 建立编辑和删除暂存区；写入入口只能由受保护的人工路由调用。 */
export function createRecordChangeRegistry(forms: BusinessForms, lookup: Lookup, api: string,
  access?: Pick<EmployeeAccessStore, 'read'>) {
  const drafts = new Map<string, { id: string; entries: Entry[]; batch: boolean }>()
  const pending = (session: string) => {
    const entry = drafts.get(session)
    if (entry && (entry.entries.some(row => row.writing) || Date.now() - (entry.entries[0]?.at ?? 0) < 30 * 60_000)) return entry
    drafts.delete(session)
    return undefined
  }
  return {
    pending(session: string): RecordChangeDraft | undefined {
      const group = pending(session)
      const first = group?.entries[0]?.draft
      if (!group || !first || !group.batch) return first
      const rows = group.entries.map(({ draft }) => ({
        ...(draft.projectCode ? { projectCode: draft.projectCode, projectName: draft.projectName ?? '' } : {}),
        ...(draft.projectId ? { projectId: draft.projectId } : {}),
        id: draft.id, target: draft.target, blocked: draft.blocked, impact: draft.impact,
        completed: !!draft.completed, uncertain: !!draft.uncertain,
      }))
      return { ...first, completed: false, uncertain: false, id: group.id, surface: batchDeleteSurface(group.id), rows }
    },
    dismiss(session: string, id: unknown) {
      const entry = pending(session)
      if (entry && entry.id === id && !entry.entries.some(row => row.writing)) drafts.delete(session)
    },
    async open(session: string, operationId: string, recordId: number | string | readonly string[], changes: unknown,
      signal: AbortSignal, pathParams?: unknown) {
      if (pending(session)) throw new ReportRequestError(409)
      const action = await lookup.operation(operationId)
      const project = action?.method === 'DELETE' && action.path === projectDeletePath
      if (!action || !(project || pathPattern.test(action.path))
        || !((action.method === 'DELETE' && action.render === 'confirm' && action.action === 'delete')
          || ((action.method === 'PUT' || action.method === 'PATCH')
            && action.render === 'form' && action.action === 'update')))
        throw new ReportRequestError(404)
      const listTemplate = project ? projectDeletePath + '/delete-preview' : action.path.slice(0, -5)
      const list = await lookup.listOperation(listTemplate)
      if (!list || !list.permission || !action.permission) throw new ReportRequestError(404)
      const lease = forms.require(session)
      const params = action.params ?? []
      const idParam = params.find(param => param.name === 'id' && param.in === 'path')
        ?? { name: 'id', in: 'path' as const, type: 'integer', required: true, description: '' }
      const parentParams = params.filter(param => param.name !== 'id')
      const parentValues = parsePathValues(project ? '' : listTemplate, parentParams, pathParams)
      const listPath = project ? listTemplate : bindOperationPath(listTemplate, parentValues)
      if (await checkActionAccess(forms, lease, access, action.permission, false) !== 'permission_granted'
        || await checkActionAccess(forms, lease, access, list.permission, false) !== 'permission_granted') throw new ReportRequestError(403)
      const fields = action.method === 'DELETE' ? [] : await lookup.operationFields(operationId)
      if (action.method !== 'DELETE' && (!fields?.length || fields.some(def => def.unsupported))) throw new ReportRequestError(422)
      const listInput = typeof recordId === 'object'
      const ids = listInput ? recordId : [String(recordId)]
      const batch = ids.length > 1
      if (!ids.length || ids.some(id => typeof id !== 'string' || !id.trim()) || new Set(ids).size !== ids.length
        || (listInput && action.method !== 'DELETE')) throw new ReportRequestError(400)
      if (project) {
        const entries: Entry[] = []
        // 分组读取预览，保持清单顺序，所有预览完成后才发布一个确认窗口。
        for (let offset = 0; offset < ids.length; offset += 4) {
          const chunk = await Promise.all(ids.slice(offset, offset + 4).map(async (code): Promise<Entry> => {
            const pathValues = parsePathValues(action.path, params, { code })
            const body = await call(api, bindOperationPath(listPath, pathValues), 'GET', lease.credential, signal)
            const preview = parseProjectPreview(body, code)
            const draft: RecordChangeDraft = { id: randomUUID(), kind: 'delete', title: action.summary.split(' / ')[0] ?? '',
              projectCode: code, projectName: preview.name, ...preview.identity,
              target: [code, preview.name].join(' · ').slice(0, 300), impact: preview.impact, blocked: preview.blocked,
              fields: [], original: {}, content: {} }
            return { draft, previewToken: preview.token, action, list, recordId: code, pathValues,
              listPath, snapshot: '', at: Date.now(), writing: false }
          }))
          entries.push(...chunk)
        }
        forms.browser(session, lease.credential)
        if (pending(session)) throw new ReportRequestError(409)
        const first = entries[0]
        if (!first) throw new ReportRequestError(400)
        drafts.set(session, { id: batch ? randomUUID() : first.draft.id, entries, batch })
        return first.draft
      }
      const records = await findRecords(api, listPath, ids, lease.credential, signal)
      forms.browser(session, lease.credential)
      if (pending(session)) throw new ReportRequestError(409)
      const entries = records.map((original): Entry => {
        const recordId = String(original.id)
        const pathValues = parsePathValues(action.path, [...parentParams, idParam], { ...parentValues, id: recordId })
        const draft: RecordChangeDraft = { id: randomUUID(), kind: action.method === 'DELETE' ? 'delete' : 'edit',
          title: action.summary.split(' / ')[0] ?? '',
          target: [targetLabel(original, recordId), ...Object.entries(parentValues).map(([key, value]) => `${key}=${value}`)].join(' · ').slice(0, 300),
          fields: fields ?? [], original: existingContent(fields ?? [], original, {}),
          content: existingContent(fields ?? [], original, changes) }
        return { draft, action, list, recordId, pathValues, listPath, snapshot: JSON.stringify(original), at: Date.now(), writing: false }
      })
      const draft = entries[0]?.draft
      if (!draft) throw new ReportRequestError(404)
      drafts.set(session, { id: batch ? randomUUID() : draft.id, entries, batch })
      return draft
    },
    async submit(session: string, credential: Credential, input: unknown, signal: AbortSignal) {
      const group = pending(session)
      const entry = group?.entries.find(row => row.draft.id === field(input, 'id'))
      if (!entry) throw new ReportRequestError(404)
      forms.browser(session, credential)
      if (group?.entries.some(row => row.writing) || entry.draft.uncertain) throw new ReportRequestError(409)
      if (entry.draft.blocked) throw new ReportRequestError(409)
      if (entry.draft.completed) return { completed: true }
      const content = field(input, 'content')
      if (entry.draft.kind === 'edit' && !record(content)) throw new ReportRequestError(400)
      if (entry.draft.kind === 'delete' && content !== undefined) throw new ReportRequestError(400)
      if (record(content) && Object.keys(content).some(key => !entry.draft.fields.some(def => def.key === key)))
        throw new ReportRequestError(400)
      const values = entry.draft.kind === 'edit' ? editPayload(entry.draft.fields, content, entry.draft.original) : undefined
      if (values?.invalid.length) throw new ReportRequestError(422)
      if (entry.draft.kind === 'edit' && entry.draft.fields.every(def => field(content, def.key) === entry.draft.original[def.key]))
        throw new ReportRequestError(400)
      entry.writing = true
      let dispatched = false
      try {
        const action = await lookup.operation(entry.action.operationId)
        if (!action || JSON.stringify(action) !== JSON.stringify(entry.action)) throw new ReportRequestError(412)
        const list = await lookup.listOperation(entry.list.path)
        if (!list || JSON.stringify(list) !== JSON.stringify(entry.list)) throw new ReportRequestError(412)
        const currentFields = entry.draft.kind === 'delete' ? [] : await lookup.operationFields(action.operationId)
        if (JSON.stringify(currentFields) !== JSON.stringify(entry.draft.fields)) throw new ReportRequestError(412)
        const lease = forms.browser(session, credential)
        if (await checkActionAccess(forms, lease, access, action.permission, false) !== 'permission_granted'
          || await checkActionAccess(forms, lease, access, entry.list.permission, false) !== 'permission_granted') throw new ReportRequestError(403)
        if (entry.previewToken === undefined) {
          const [current] = await findRecords(api, entry.listPath, [String(entry.recordId)], credential, signal)
          if (JSON.stringify(current) !== entry.snapshot) throw new ReportRequestError(412)
        }
        signal.throwIfAborted()
        dispatched = true
        await call(api, bindOperationPath(action.path, entry.pathValues), action.method, credential, signal,
          entry.previewToken === undefined ? values?.payload : { preview_token: entry.previewToken })
        entry.draft = { ...entry.draft, completed: true }
        if (entry.draft.kind === 'edit') publishBusinessSuccess(forms, { id: entry.draft.id, session,
          method: action.method, path: action.path, title: entry.draft.title, recordId: String(entry.recordId),
          receiptField: 'id', pathParams: entry.pathValues })
        return { completed: true }
      } catch (error) {
        if (dispatched && !(error instanceof ReportRequestError && definiteRejection.has(error.status))) {
          entry.draft = { ...entry.draft, uncertain: true }
          throw new ReportRequestError(502)
        }
        throw error
      } finally { entry.writing = false }
    },
  }
}
