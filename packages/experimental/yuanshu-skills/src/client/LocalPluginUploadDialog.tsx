/** 本机插件上传弹窗：填写后台登记字段，由宿主打包本机插件并提交到插件市场。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { MarketCard } from './skills-store.ts'
import type { PluginDraft } from './plugin-model.ts'
import { EMPTY_PLUGIN_DRAFT, pluginErrorMessage, validateLocalPluginDraft } from './plugin-viewmodel.ts'
import { executePluginOperation } from './plugin-operation.ts'
import { packageLocalPlugin } from './plugin-source.ts'
import css from './plugins.module.css'

/** 本机插件上传弹窗属性。 */
export interface LocalPluginUploadDialogProps extends PropsLocale<'yuanshu.skills'> {
  /** 已安装插件卡片。 */
  readonly card: MarketCard
  /** 关闭弹窗。 */
  readonly onClose: () => void
}

function suggestedKey(id: string): string {
  return id.toLowerCase().replace(/^@[^/]+\//u, '').replace(/[^a-z0-9._-]+/gu, '-')
    .replace(/^[^a-z]+/u, '').slice(0, 64) || 'plugin'
}

function initialDraft(card: MarketCard): PluginDraft {
  const tenant = typeof localStorage === 'undefined' ? null : localStorage.getItem('yuanshu-active-tenant')
  return {
    ...EMPTY_PLUGIN_DRAFT,
    pluginKey: suggestedKey(card.id),
    name: card.name === '' ? card.id : card.name,
    description: card.description,
    version: card.version,
    ownerTenantId: tenant !== null && /^[1-9]\d*$/u.test(tenant) ? tenant : '',
  }
}

/**
 * 渲染本机插件上传表单，提交成功后显示成功提示，失败时保留表单并展示原因。
 * @param props - 已安装插件卡片、文案与关闭回调。
 * @returns 上传弹窗。
 */
export function LocalPluginUploadDialog({ card, t, onClose }: LocalPluginUploadDialogProps) {
  const [draft, setDraft] = useState<PluginDraft>(() => initialDraft(card))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [success, setSuccess] = useState<string>()
  const createdId = useRef<string | undefined>(undefined)
  const abort = useRef<AbortController | undefined>(undefined)

  useEffect(() => () => { abort.current?.abort() }, [])

  const onChange = useCallback((event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const target = event.currentTarget
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const { name, checked } = target
      setDraft(current => ({ ...current, [name]: checked }))
      return
    }
    const { name, value } = target
    setDraft(current => ({ ...current, [name]: value }))
  }, [])

  const submit = useCallback(async () => {
    if (busy) return
    const invalid = validateLocalPluginDraft(draft)
    if (invalid !== undefined) { setError(invalid); setSuccess(undefined); return }
    setBusy(true)
    setError(undefined)
    setSuccess(undefined)
    const controller = new AbortController()
    abort.current = controller
    try {
      const file = await packageLocalPlugin(card.id, AbortSignal.any([
        controller.signal, AbortSignal.timeout(10 * 60_000),
      ]))
      const editor = createdId.current === undefined
        ? { kind: 'create' as const }
        : { kind: 'create' as const, createdId: createdId.current }
      await executePluginOperation(editor, { ...draft, file }, (id) => { createdId.current = id }, controller.signal)
      if (controller.signal.aborted) return
      setSuccess(t('localPlugin.success'))
    } catch (cause) {
      if (!controller.signal.aborted) setError(pluginErrorMessage(cause))
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }, [busy, card.id, draft, t])

  const onSubmit = useCallback(() => { void submit() }, [submit])

  return <Modal open closeLabel={t('skills.close')} title={t('localPlugin.title')} onClose={onClose} maxWidth={640}
    footer={success !== undefined
      ? <Button onClick={onClose}>{t('skills.close')}</Button>
      : <><Button onClick={onClose} disabled={busy}>{t('skills.cancel')}</Button>
        <Button onClick={onSubmit} disabled={busy}>{busy ? t('localPlugin.submitting') : t('localPlugin.submit')}</Button></>}>
    {success !== undefined
      ? <p className={css.success} role="status">{success}</p>
      : <div className={css.form}>
        <p className={css.formHint}>{t('localPlugin.hint')} {t('localPlugin.requiredHint')}</p>
        {error !== undefined && <p className={css.error} role="alert">{error}</p>}
        <section className={css.section}>
          <h3 className={css.sectionTitle}>{t('localPlugin.sectionBasic')}</h3>
          <div className={css.grid2}>
            <label className={css.field}><span>{t('localPlugin.key')}
              <span className={css.required} aria-hidden="true">*</span></span>
            <input name="pluginKey" value={draft.pluginKey} placeholder={t('localPlugin.keyPlaceholder')}
              disabled={busy} onChange={onChange} /></label>
            <label className={css.field}><span>{t('localPlugin.name')}
              <span className={css.required} aria-hidden="true">*</span></span>
            <input name="name" value={draft.name} placeholder={t('localPlugin.namePlaceholder')}
              disabled={busy} onChange={onChange} /></label>
            <label className={css.field}><span>{t('localPlugin.scope')}
              <span className={css.required} aria-hidden="true">*</span></span>
            <select name="scope" value={draft.scope} disabled={busy} onChange={onChange}>
              <option value="global">{t('localPlugin.scopeGlobal')}</option>
              <option value="tenant">{t('localPlugin.scopeTenant')}</option>
            </select></label>
            {draft.scope === 'tenant' && <label className={css.field}><span>{t('localPlugin.ownerTenant')}
              <span className={css.required} aria-hidden="true">*</span></span>
            <input name="ownerTenantId" value={draft.ownerTenantId} disabled={busy} onChange={onChange} /></label>}
            <label className={css.field}><span>{t('localPlugin.category')}</span>
              <input name="category" value={draft.category} placeholder={t('localPlugin.categoryPlaceholder')}
                disabled={busy} onChange={onChange} /></label>
            <label className={css.field}><span>{t('localPlugin.icon')}</span>
              <input name="icon" value={draft.icon} placeholder={t('localPlugin.iconPlaceholder')}
                disabled={busy} onChange={onChange} /></label>
            <label className={`${css.field} ${css.span2}`}><span>{t('localPlugin.description')}</span>
              <textarea name="description" value={draft.description}
                placeholder={t('localPlugin.descriptionPlaceholder')} disabled={busy} onChange={onChange} /></label>
          </div>
        </section>
        <section className={css.section}>
          <h3 className={css.sectionTitle}>{t('localPlugin.sectionVersion')}</h3>
          <div className={css.grid2}>
            <label className={css.field}><span>{t('localPlugin.version')}
              <span className={css.required} aria-hidden="true">*</span></span>
            <input name="version" value={draft.version} placeholder={t('localPlugin.versionPlaceholder')}
              disabled={busy} onChange={onChange} /></label>
            <label className={css.field}><span>{t('localPlugin.range')}</span>
              <input name="workbenchVersionRange" value={draft.workbenchVersionRange}
                placeholder={t('localPlugin.rangePlaceholder')} disabled={busy} onChange={onChange} /></label>
            <label className={`${css.field} ${css.span2}`}><span>{t('localPlugin.notes')}</span>
              <textarea name="releaseNotes" value={draft.releaseNotes}
                placeholder={t('localPlugin.notesPlaceholder')} disabled={busy} onChange={onChange} /></label>
          </div>
          <label className={css.check}><input name="mandatory" type="checkbox" checked={draft.mandatory} disabled={busy}
            onChange={onChange} />{t('localPlugin.mandatory')}</label>
        </section>
      </div>}
  </Modal>
}
