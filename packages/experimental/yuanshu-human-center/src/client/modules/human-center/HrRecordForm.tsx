/** 人力单据通用新增/编辑表单：按后台 schema 动态渲染字段并提交到同源写代理。 */
import { useCallback, useMemo, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrReferenceField } from './HrReferenceField.tsx'
import { createHrRecord, updateHrRecord, uploadHrFile } from './hr-resource-source.ts'
import { hrEditableFields, hrInputValue, hrPayloadValue, hrStatusFlow } from './hr-record-form-viewmodel.ts'
import type { HrFieldDef, HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import css from './hr-record-form.module.css'

/**
 * 渲染人力单据新增或编辑弹窗。
 * @param props - 资源标识、表单契约、编辑记录、快捷办理初始上下文与保存回调。
 * @returns 可编辑字段表单弹窗。
 */
export function HrRecordForm({ resource, schema, mode, record, includeFields, initialValues: presetValues,
  initialLabels: presetLabels, onClose, onSaved }: {
  readonly resource: string
  readonly schema: HrResourceSchema | undefined
  readonly mode: 'create' | 'edit'
  readonly record?: HrRecordRow | undefined
  /** 快捷办理只展示的动作字段顺序；缺省时按 schema 展示全部可编辑字段。 */
  readonly includeFields?: readonly string[] | undefined
  /** 新增时预填的字段文本值。 */
  readonly initialValues?: Readonly<Record<string, string>> | undefined
  /** 新增时预填关联字段的显示名称。 */
  readonly initialLabels?: Readonly<Record<string, string>> | undefined
  readonly onClose: () => void
  readonly onSaved: (result: unknown) => void
}) {
  const editableFields = useMemo(() => hrEditableFields(schema), [schema])
  const fields = useMemo(() => {
    if (includeFields === undefined) return editableFields
    const byName = new Map(editableFields.map(field => [field.name, field]))
    return includeFields.flatMap((name) => {
      const field = byName.get(name)
      return field === undefined ? [] : [field]
    })
  }, [editableFields, includeFields])
  const statusFlow = useMemo(() => hrStatusFlow(schema, mode === 'edit' ? record : undefined), [schema, record, mode])
  // 声明流转规则的单据在详情中通过“下一步”动作推进状态，编辑弹窗不再重复展示状态字段。
  const visibleFields = useMemo(() => fields.filter(field =>
    !(mode === 'edit' && statusFlow.restricted && field.name === schema?.statusField)),
  [fields, mode, statusFlow.restricted, schema?.statusField])
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(
    visibleFields.map(field => [field.name, mode === 'edit'
      ? hrInputValue(field, record?.[field.name])
      : presetValues?.[field.name] ?? ''])))
  const [initialValues] = useState(values)
  const [fileNames, setFileNames] = useState<Readonly<Record<string, string>>>({})
  const [uploadingField, setUploadingField] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const title = schema?.title !== undefined && schema.title !== '' ? schema.title : '记录'
  const recordLabels = useMemo<Readonly<Record<string, unknown>>>(() => {
    const labels = record?._reference_labels
    const existing = typeof labels === 'object' && labels !== null && !Array.isArray(labels)
      ? labels as Readonly<Record<string, unknown>> : {}
    return { ...(presetLabels ?? {}), ...existing }
  }, [record, presetLabels])
  const statusName = schema?.statusField
  const statusRestricted = mode === 'edit' && statusFlow.restricted
  const protectedState = mode === 'edit' && statusFlow.protectedState
  const logValue = (name: string, value: string): void => {
    setValues(previous => ({ ...previous, [name]: value }))
    setError('')
  }
  const applyFacts = useCallback((facts: Readonly<Record<string, unknown>> | undefined): void => {
    if (facts === undefined) return
    setValues((previous) => {
      let changed = false
      const next = { ...previous }
      for (const field of visibleFields) {
        if (!(field.name in facts)) continue
        const text = hrInputValue(field, facts[field.name])
        if (previous[field.name] === text) continue
        next[field.name] = text
        changed = true
      }
      return changed ? next : previous
    })
  }, [visibleFields])
  const changeReference = useCallback((name: string, value: string, facts?: Readonly<Record<string, unknown>>): void => {
    setValues(previous => ({ ...previous, [name]: value }))
    setError('')
    applyFacts(facts)
  }, [applyFacts])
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
    const missing = visibleFields.filter(field => field.required === true && (values[field.name] ?? '').trim() === '')
    if (missing.length > 0) { setError(`请填写必填字段：${missing.map(field => field.title).join('、')}`); return }
    const payload: Record<string, unknown> = {}
    for (const field of visibleFields) {
      const raw = values[field.name] ?? ''
      if (mode === 'edit' && raw === initialValues[field.name]) continue
      if (raw.trim() === '') {
        if (mode === 'edit') payload[field.name] = null
        continue
      }
      const converted = hrPayloadValue(field, raw)
      if (converted.error !== undefined) { setError(converted.error); return }
      payload[field.name] = converted.value
    }
    if (mode === 'edit' && Object.keys(payload).length === 0) {
      setError('未检测到需要保存的字段变更。')
      return
    }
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
  return <WorkbenchModal open title={mode === 'create' ? `新增${title}` : `编辑${title}`} closeLabel="关闭" onClose={close} maxWidth={760}>
    <form className={css.form} onSubmit={(event) => { event.preventDefault(); void save() }}>
      <p className={css.lead}>{mode === 'create'
        ? `按「${title}」表单契约填写字段；带 * 的字段为必填项。`
        : protectedState
          ? '当前单据已进入流转后的状态，状态字段只能通过「下一步」推进；其他字段仍可编辑。'
          : '只提交发生变化的字段；已生效单据按后台状态流转规则处理。'}</p>
      {visibleFields.length === 0
        ? <p className={css.empty}>当前资源未提供可编辑字段。</p>
        : <div className={css.fields}>{visibleFields.map((field) => {
          const value = values[field.name] ?? ''
          const wide = field.widget === 'textarea' || field.widget === 'json'
          const isStatus = field.name === statusName
          const locked = busy
          const options = statusRestricted && isStatus ? statusFlow.options : field.options ?? []
          const parentField = field.referenceParent === undefined ? undefined : fields.find(item => item.name === field.referenceParent)
          const label = <span>{field.title}{field.required === true && <em className={css.required} aria-hidden="true"> *</em>}</span>
          if (field.widget === 'reference' && field.reference !== 'files') {
            const recordLabel = recordLabels[field.name]
            return <div key={field.name} className={`${css.field}${wide ? ` ${css.wide}` : ''}`} title={field.description}>
              {label}
              <HrReferenceField resource={resource} field={field} value={value}
                parentValue={field.referenceParent === undefined ? undefined : values[field.referenceParent] ?? ''}
                parentTitle={parentField?.title}
                recordLabel={typeof recordLabel === 'string' ? recordLabel : undefined}
                disabled={locked}
                onChange={changeReference} />
            </div>
          }
          return <label key={field.name} className={wide ? `${css.field} ${css.wide}` : css.field}
            title={field.description}>
            {label}
            {field.widget === 'switch'
              ? <input type="checkbox" checked={value === 'true'} disabled={locked}
                onChange={(event) => { logValue(field.name, event.currentTarget.checked ? 'true' : 'false') }} />
              : field.widget === 'reference'
                ? renderFileReference(field)
                : field.widget === 'select'
                  ? <select value={value} disabled={locked} onChange={(event) => { logValue(field.name, event.target.value) }}>
                    <option value="">请选择</option>
                    {value !== '' && !options.some(option => option.value === value)
                      && <option value={value}>{value}</option>}
                    {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  : field.widget === 'textarea' || field.widget === 'json'
                    ? <textarea rows={field.widget === 'json' ? 4 : 2} value={value} disabled={locked}
                      placeholder={field.description} onChange={(event) => { logValue(field.name, event.target.value) }} />
                    : <input type={field.widget === 'date' ? 'date' : field.widget === 'datetime' ? 'datetime-local'
                      : field.widget === 'month' ? 'month' : field.widget === 'number' ? 'number' : 'text'}
                    value={value} disabled={locked} placeholder={field.description}
                    maxLength={field.maxLength} min={field.min} max={field.max}
                    step={field.type === 'integer' ? 1 : field.widget === 'number' ? 'any' : undefined}
                    onChange={(event) => { logValue(field.name, event.target.value) }} />}
          </label>
        })}</div>}
      {error !== '' && <p className={css.error} role="alert">{error}</p>}
      <div className={css.actions}>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={close}>取消</Button>
        <Button type="submit" size="sm" variant="primary" disabled={busy || uploadingField !== '' || visibleFields.length === 0}>
          {busy ? '正在保存…' : '保存'}
        </Button>
      </div>
    </form>
  </WorkbenchModal>
}
