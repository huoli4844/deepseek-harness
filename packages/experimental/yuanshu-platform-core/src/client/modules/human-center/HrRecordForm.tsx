/** 人力单据通用新增/编辑表单：按后台 schema 动态渲染字段并提交到同源写代理。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal } from '../../shared/BusinessFormModal.tsx'
import { createHrRecord, fetchHrFieldOptions, updateHrRecord, uploadHrFile } from './hr-resource-source.ts'
import type { HrFieldDef, HrFieldOption, HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import css from './hr-record-form.module.css'

type ReferenceState = Readonly<Record<string, readonly HrFieldOption[] | 'loading' | 'error'>>

function initialValue(field: HrFieldDef, record: HrRecordRow | undefined): string {
  const raw = record?.[field.name]
  if (raw === null || raw === undefined) return ''
  if (typeof raw === 'boolean') return raw ? 'true' : 'false'
  if (field.widget === 'datetime' && typeof raw === 'string') {
    const matched = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/u.exec(raw)
    return matched === null ? raw : `${matched[1] ?? ''}T${matched[2] ?? ''}`
  }
  if (field.widget === 'month' && typeof raw === 'string') return raw.slice(0, 7)
  if (typeof raw === 'object') return JSON.stringify(raw)
  if (typeof raw === 'number') return String(raw)
  return typeof raw === 'string' ? raw : ''
}

function toPayloadValue(field: HrFieldDef, raw: string): { readonly value?: unknown; readonly error?: string } {
  const text = raw.trim()
  if (field.widget === 'switch') return { value: raw === 'true' }
  if (field.widget === 'json') {
    try {
      const parsed: unknown = JSON.parse(raw)
      return { value: parsed }
    } catch {
      return { error: `${field.title} 需要填写有效的 JSON。` }
    }
  }
  if (field.type === 'integer' || field.type === 'number' || field.widget === 'number') {
    const number = Number(text)
    if (!Number.isFinite(number)) return { error: `${field.title} 需要填写有效数字。` }
    if (field.type === 'integer' && !Number.isInteger(number)) return { error: `${field.title} 需要填写整数。` }
    if (field.min !== undefined && number < field.min) return { error: `${field.title} 不能小于 ${String(field.min)}。` }
    if (field.max !== undefined && number > field.max) return { error: `${field.title} 不能大于 ${String(field.max)}。` }
    return { value: number }
  }
  if (field.widget === 'datetime' && text !== '') {
    const normalized = text.replace('T', ' ')
    return { value: normalized.length === 16 ? `${normalized}:00` : normalized }
  }
  return { value: text }
}

/**
 * 渲染人力单据新增或编辑弹窗。
 * @param props - 资源标识、表单契约、编辑记录与保存回调。
 * @returns 可编辑字段表单弹窗。
 */
export function HrRecordForm({ resource, schema, mode, record, onClose, onSaved }: {
  readonly resource: string
  readonly schema: HrResourceSchema | undefined
  readonly mode: 'create' | 'edit'
  readonly record?: HrRecordRow | undefined
  readonly onClose: () => void
  readonly onSaved: (result: unknown) => void
}) {
  const fields = useMemo(() => schema?.fields ?? [], [schema])
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(
    fields.map(field => [field.name, mode === 'edit' ? initialValue(field, record) : ''])))
  const [initialValues] = useState(values)
  const [references, setReferences] = useState<ReferenceState>({})
  const [fileNames, setFileNames] = useState<Readonly<Record<string, string>>>({})
  const [uploadingField, setUploadingField] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const title = schema?.title !== undefined && schema.title !== '' ? schema.title : '记录'
  const recordLabels = useMemo<Readonly<Record<string, unknown>>>(() => {
    const labels = record?._reference_labels
    return typeof labels === 'object' && labels !== null && !Array.isArray(labels)
      ? labels as Readonly<Record<string, unknown>> : {}
  }, [record])
  const referenceFields = useMemo(
    () => fields.filter(field => field.widget === 'reference' && field.reference !== 'files'), [fields])
  useEffect(() => {
    if (referenceFields.length === 0) return
    const controller = new AbortController()
    setReferences(Object.fromEntries(referenceFields.map(field => [field.name, 'loading' as const])))
    void Promise.all(referenceFields.map(async (field): Promise<readonly [string, readonly HrFieldOption[] | 'error']> => {
      try {
        return [field.name, await fetchHrFieldOptions(resource, field.name, controller.signal)] as const
      } catch {
        return [field.name, 'error'] as const
      }
    })).then((entries) => {
      if (controller.signal.aborted) return
      const next: Record<string, readonly HrFieldOption[] | 'error'> = {}
      for (const [name, value] of entries) next[name] = value
      setReferences(next)
    })
    return () => { controller.abort() }
  }, [referenceFields, resource])
  const logValue = (name: string, value: string): void => {
    setValues(previous => ({ ...previous, [name]: value }))
    setError('')
  }
  const close = useCallback(() => { if (!busy && uploadingField === '') onClose() }, [busy, uploadingField, onClose])
  const pickFile = async (field: HrFieldDef, file: File | undefined): Promise<void> => {
    if (file === undefined || busy || uploadingField !== '') return
    setUploadingField(field.name)
    setError('')
    try {
      const uploaded = await uploadHrFile(file, AbortSignal.timeout(120_000))
      setValues(previous => ({ ...previous, [field.name]: String(uploaded.id) }))
      setFileNames(previous => ({ ...previous, [field.name]: uploaded.name }))
    } catch (failure) {
      setError(failure instanceof Error && failure.message.trim() !== '' ? failure.message : '文件上传失败，请稍后重试。')
    } finally {
      setUploadingField('')
    }
  }
  const save = async (): Promise<void> => {
    if (busy || uploadingField !== '') return
    const missing = fields.filter(field => field.required === true && (values[field.name] ?? '').trim() === '')
    if (missing.length > 0) { setError(`请填写必填字段：${missing.map(field => field.title).join('、')}`); return }
    const payload: Record<string, unknown> = {}
    for (const field of fields) {
      const raw = values[field.name] ?? ''
      if (mode === 'edit' && raw === initialValues[field.name]) continue
      if (raw.trim() === '') {
        if (mode === 'edit') payload[field.name] = null
        continue
      }
      const converted = toPayloadValue(field, raw)
      if (converted.error !== undefined) { setError(converted.error); return }
      payload[field.name] = converted.value
    }
    if (mode === 'edit' && Object.keys(payload).length === 0) { setError('未检测到需要保存的字段变更。'); return }
    const rawRecordId = record?.id
    const recordId = typeof rawRecordId === 'number' || typeof rawRecordId === 'string' ? rawRecordId : undefined
    if (mode === 'edit' && recordId === undefined) {
      setError('当前记录缺少有效标识，无法保存。'); return
    }
    setBusy(true)
    setError('')
    try {
      const result = mode === 'create'
        ? await createHrRecord(resource, payload, AbortSignal.timeout(30_000))
        : await updateHrRecord(resource, recordId ?? '', payload, AbortSignal.timeout(30_000))
      onSaved(result)
    } catch (failure) {
      setError(failure instanceof Error && failure.message.trim() !== '' ? failure.message : '保存失败，请检查后重试。')
    } finally {
      setBusy(false)
    }
  }
  const renderFileReference = (field: HrFieldDef) => {
    const value = values[field.name] ?? ''
    const recordLabel = recordLabels[field.name]
    const label = fileNames[field.name]
      ?? (typeof recordLabel === 'string' && recordLabel !== '' ? recordLabel : value !== '' ? `文件 #${value}` : '未选择文件')
    const disabled = busy || uploadingField !== ''
    return <div className={css.fileField}>
      <span className={css.fileName} title={label}>{label}</span>
      <div className={css.fileActions}>
        <label className={css.filePick} data-disabled={disabled ? 'true' : undefined}>
          {uploadingField === field.name ? '正在上传…' : value === '' ? '选择文件' : '重新上传'}
          <input type="file" disabled={disabled} onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            void pickFile(field, file)
          }} />
        </label>
        {value !== '' && <button type="button" className={css.fileClear} disabled={disabled}
          onClick={() => { logValue(field.name, '') }}>移除</button>}
      </div>
    </div>
  }
  const renderReference = (field: HrFieldDef) => {
    if (field.reference === 'files') return renderFileReference(field)
    const state = references[field.name] ?? 'loading'
    const value = values[field.name] ?? ''
    if (state === 'loading') return <select value={value} disabled aria-label={field.title}>
      <option value="">正在加载关联选项…</option>
    </select>
    if (state === 'error' || state.length === 0) return <input value={value} disabled={busy}
      inputMode={field.type === 'integer' ? 'numeric' : undefined}
      placeholder={`输入${field.title}关联编号`} onChange={(event) => { logValue(field.name, event.target.value) }} />
    const referenceLabel = recordLabels[field.name]
    const missing = value !== '' && !state.some(option => option.value === value)
    return <select value={value} disabled={busy} onChange={(event) => { logValue(field.name, event.target.value) }}>
      <option value="">请选择${field.title}</option>
      {missing && <option value={value}>{typeof referenceLabel === 'string' && referenceLabel !== '' ? referenceLabel : `${field.title} #${value}`}</option>}
      {state.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  }
  return <WorkbenchModal open title={mode === 'create' ? `新增${title}` : `编辑${title}`} closeLabel="关闭" onClose={close} maxWidth={760}>
    <form className={css.form} onSubmit={(event) => { event.preventDefault(); void save() }}>
      <p className={css.lead}>{mode === 'create'
        ? `按「${title}」表单契约填写字段；带 * 的字段为必填项。`
        : '只提交发生变化的字段；已生效单据按后台状态流转规则处理。'}</p>
      {fields.length === 0
        ? <p className={css.empty}>当前资源未提供可编辑字段。</p>
        : <div className={css.fields}>{fields.map((field) => {
          const value = values[field.name] ?? ''
          const wide = field.widget === 'textarea' || field.widget === 'json'
          return <label key={field.name} className={wide ? `${css.field} ${css.wide}` : css.field}
            title={field.description}>
            <span>{field.title}{field.required === true && <em className={css.required} aria-hidden="true"> *</em>}</span>
            {field.widget === 'switch'
              ? <input type="checkbox" checked={value === 'true'} disabled={busy}
                onChange={(event) => { logValue(field.name, event.currentTarget.checked ? 'true' : 'false') }} />
              : field.widget === 'reference'
                ? renderReference(field)
                : field.widget === 'select'
                  ? <select value={value} disabled={busy} onChange={(event) => { logValue(field.name, event.target.value) }}>
                    <option value="">请选择</option>
                    {value !== '' && !(field.options ?? []).some(option => option.value === value)
                      && <option value={value}>{value}</option>}
                    {(field.options ?? []).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  : field.widget === 'textarea' || field.widget === 'json'
                    ? <textarea rows={field.widget === 'json' ? 4 : 2} value={value} disabled={busy}
                      placeholder={field.description} onChange={(event) => { logValue(field.name, event.target.value) }} />
                    : <input type={field.widget === 'date' ? 'date' : field.widget === 'datetime' ? 'datetime-local'
                      : field.widget === 'month' ? 'month' : field.widget === 'number' ? 'number' : 'text'}
                    value={value} disabled={busy} placeholder={field.description}
                    maxLength={field.maxLength} min={field.min} max={field.max}
                    step={field.type === 'integer' ? 1 : field.widget === 'number' ? 'any' : undefined}
                    onChange={(event) => { logValue(field.name, event.target.value) }} />}
          </label>
        })}</div>}
      {error !== '' && <p className={css.error} role="alert">{error}</p>}
      <div className={css.actions}>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={close}>取消</Button>
        <Button type="submit" size="sm" variant="primary" disabled={busy || uploadingField !== '' || fields.length === 0}>
          {busy ? '正在保存…' : '保存'}
        </Button>
      </div>
    </form>
  </WorkbenchModal>
}
