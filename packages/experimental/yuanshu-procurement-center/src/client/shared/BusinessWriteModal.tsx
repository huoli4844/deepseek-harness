/* jscpd:ignore-start */
/** 业务写操作弹窗：收集字段、展示二次确认、提交并处理等待、失败与成功回执。 */
import { useCallback, useId, useState } from 'react'
import type { BusinessWriteAction, BusinessWriteField, BusinessWriteValues } from './business-write.ts'
import { WorkbenchModal } from './BusinessFormModal.tsx'
import css from './business-write-modal.module.css'

/** 将异常转换为可读提示，不向页面暴露技术诊断。 */
function errorText(error: unknown): string {
  if (error instanceof Error && error.message.trim() !== '') return error.message
  return '操作未成功，请检查后重试。'
}

function initialFieldValues(action: BusinessWriteAction): Record<string, string | boolean> {
  const values: Record<string, string | boolean> = {}
  for (const field of action.fields) {
    const initial = action.initialValues?.[field.name]
    values[field.name] = field.type === 'checkbox' ? initial === true : typeof initial === 'string' ? initial : ''
  }
  return values
}

function displayValue(field: BusinessWriteField, value: string | boolean | undefined): string {
  if (field.type === 'checkbox') return value === true ? '是' : '否'
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === '') return '未填写'
  if (field.type === 'select') return field.options?.find(option => option.value === text)?.label ?? text
  return text
}

/** 渲染受控字段输入；字段标签与控件通过 id 关联。 */
function FieldInput({ field, fieldId, value, disabled, onChange }: {
  readonly field: BusinessWriteField
  readonly fieldId: string
  readonly value: string | boolean | undefined
  readonly disabled: boolean
  readonly onChange: (name: string, value: string | boolean) => void
}) {
  if (field.type === 'checkbox') {
    return <label className={`${css.checkField} ${css.wideField}`} htmlFor={fieldId}>
      <input id={fieldId} type="checkbox" checked={value === true} disabled={disabled}
        onChange={(event) => { onChange(field.name, event.currentTarget.checked) }} />
      <span>{field.label}</span>
    </label>
  }
  const text = typeof value === 'string' ? value : ''
  return <label className={field.type === 'textarea' ? `${css.field} ${css.wideField}` : css.field} htmlFor={fieldId}>
    <span>{field.label}{field.required === true && <em className={css.required} aria-hidden="true">*</em>}</span>
    {field.type === 'textarea' ? <textarea id={fieldId} value={text} placeholder={field.placeholder} disabled={disabled}
      onChange={(event) => { onChange(field.name, event.currentTarget.value) }} />
      : field.type === 'select' ? <select id={fieldId} value={text} disabled={disabled}
        onChange={(event) => { onChange(field.name, event.currentTarget.value) }}>
        <option value="">请选择</option>
        {field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
        : <input id={fieldId} type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
          value={text} placeholder={field.placeholder} min={field.min} step={field.step} disabled={disabled}
          onChange={(event) => { onChange(field.name, event.currentTarget.value) }} />}
  </label>
}

/** 业务写操作弹窗：编辑 → 二次确认 → 提交回执；失败保留输入并允许重试。 */
export function BusinessWriteModal({ action, onClose, onSubmit }: {
  readonly action: BusinessWriteAction
  readonly onClose: () => void
  readonly onSubmit: (values: BusinessWriteValues) => Promise<string | void>
}) {
  const prefix = useId()
  const [values, setValues] = useState<Record<string, string | boolean>>(() => initialFieldValues(action))
  const [step, setStep] = useState<'edit' | 'confirm' | 'done'>('edit')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState('')
  const change = useCallback((name: string, value: string | boolean): void => {
    setValues(previous => ({ ...previous, [name]: value }))
    setError('')
  }, [])
  const close = useCallback((): void => { if (!pending) onClose() }, [onClose, pending])
  const firstMissing = action.fields.find(field => field.required === true && field.type !== 'checkbox'
    && (typeof values[field.name] !== 'string' || String(values[field.name]).trim() === ''))
  const submit = async (): Promise<void> => {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const message = await onSubmit(values)
      setReceipt(typeof message === 'string' && message.trim() !== '' ? message : action.successText)
      setStep('done')
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setPending(false)
    }
  }
  return <WorkbenchModal open title={action.title} closeLabel="关闭" onClose={close} maxWidth={720}>
    <div className={css.body}>
      {step === 'edit' && <>
        <p className={css.lead}>{action.description}</p>
        <div className={css.fields}>
          {action.fields.map(field => <FieldInput key={field.name} field={field} fieldId={`${prefix}-${field.name}`}
            value={values[field.name]} disabled={pending} onChange={change} />)}
        </div>
        {action.note !== undefined && <p className={css.note}>{action.note}</p>}
        {error !== '' && <p className={css.error} role="alert">{error}</p>}
        <div className={css.actions}>
          <button type="button" disabled={pending} onClick={onClose}>取消</button>
          <button type="button" data-primary="true" disabled={pending || firstMissing !== undefined}
            title={firstMissing === undefined ? undefined : `请填写${firstMissing.label}`}
            onClick={() => { setError(''); setStep('confirm') }}>下一步：确认提交</button>
        </div>
      </>}
      {step === 'confirm' && <>
        <p className={css.lead}>请核对以下内容，确认后将提交到业务系统并刷新当前数据。</p>
        <dl className={css.summary}>
          {action.fields.map(field => <div key={field.name}>
            <dt>{field.label}</dt><dd>{displayValue(field, values[field.name])}</dd>
          </div>)}
        </dl>
        {action.note !== undefined && <p className={css.note}>{action.note}</p>}
        {error !== '' && <p className={css.error} role="alert">{error}</p>}
        <div className={css.actions}>
          <button type="button" disabled={pending} onClick={() => { setError(''); setStep('edit') }}>返回修改</button>
          <button type="button" data-primary="true" disabled={pending} onClick={() => { void submit() }}>
            {pending ? '正在提交…' : action.submitLabel}</button>
        </div>
      </>}
      {step === 'done' && <>
        <div className={css.success} role="status">
          <strong>提交成功</strong>
          <span>{receipt}</span>
        </div>
        <div className={css.actions}>
          <button type="button" data-primary="true" onClick={onClose}>完成</button>
        </div>
      </>}
    </div>
  </WorkbenchModal>
}
/* jscpd:ignore-end */
