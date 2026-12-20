/** 数字人形象设置分区：内置四款形象一键切换 + 自定义文件导入；选择即时生效，浮层与数字人同步换装。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AVATAR_SELECTION_CUSTOM, AVATAR_SELECTION_EVENT, AVATAR_SELECTION_KEY,
  DEFAULT_AVATAR_SELECTION, isSupportedImageFile, readAvatarSelection,
} from './avatar-model.ts'
import { BUILTIN_AVATARS } from './builtin-avatars.ts'
import { clearAvatarModel, loadAvatarModel, saveAvatarModel } from './model-store.ts'
import css from './avatar-settings.module.css'

import { WakePhraseSettings } from './WakePhraseSettings.tsx'
import { useLocaleText, type AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

import { ReminderSettings } from './ReminderSettings.tsx'
import { WorkspaceSettings } from './WorkspaceSettings.tsx'
type SectionProps = { readonly close?: () => void
  readonly wakePhrase?: AssistantService['wakePhrase']
  readonly reminders?: AssistantService['reminders']
  readonly assistant?: AssistantService }

/** 自定义形象的展示状态：缩略图仅在图片类型时生成。 */
type CustomPreview =
  | { readonly kind: 'none' }
  | { readonly kind: 'image'; readonly url: string }
  | { readonly kind: 'vrm' }
  | { readonly kind: 'unavailable' }

/** 设置分区：由原生设置页按注册顺序渲染，无本地弹窗状态。 */
export function AvatarSettingsSection({ wakePhrase, reminders, assistant }: SectionProps) {
  const t = useLocaleText()
  const [selection, setSelection] = useState(readAvatarSelection)
  const [preview, setPreview] = useState<CustomPreview>({ kind: 'none' })
  const [busy, setBusy] = useState(false)
  const previewUrlRef = useRef<string | undefined>(undefined)

  /** 释放自定义缩略图的 Object URL，切换或卸载时防泄漏。 */
  useEffect(() => () => {
    const url = previewUrlRef.current
    if (url !== undefined) URL.revokeObjectURL(url)
  }, [])

  /** 读取自定义形象字节并生成缩略图状态；未导入或存储不可用分别降级。 */
  const refreshCustomPreview = useCallback(() => {
    void loadAvatarModel().then((data) => {
      if (data === undefined) { setPreview({ kind: 'unavailable' }); return }
      if (data.kind === 'image') {
        const previous = previewUrlRef.current
        const url = URL.createObjectURL(new Blob([data.bytes]))
        previewUrlRef.current = url
        setPreview({ kind: 'image', url })
        if (previous !== undefined) URL.revokeObjectURL(previous)
        return
      }
      setPreview({ kind: 'vrm' })
    })
  }, [])
  useEffect(refreshCustomPreview, [refreshCustomPreview])

  /** 保存选择并广播：内置 id 或 custom；广播让浮层与数字人小窗即时换装。 */
  const persistSelection = useCallback((id: string) => {
    try { window.localStorage.setItem(AVATAR_SELECTION_KEY, id) } catch { /* 隐私模式下静默降级为会话内生效 */ }
    setSelection(id)
    window.dispatchEvent(new Event(AVATAR_SELECTION_EVENT))
  }, [])

  const selectBuiltin = useCallback((id: string) => {
    persistSelection(id)
  }, [persistSelection])

  const selectCustom = useCallback(() => {
    persistSelection(AVATAR_SELECTION_CUSTOM)
  }, [persistSelection])

  /** 导入自定义形象：图片与 VRM 都落本机存储，导入成功后自动切换到自定义。 */
  const importFile = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file === undefined) return
    const isImage = isSupportedImageFile(file.name, file.type)
    setBusy(true)
    void file.arrayBuffer().then(bytes => saveAvatarModel({ kind: isImage ? 'image' : 'vrm', bytes }))
      .then(() => { setBusy(false); refreshCustomPreview(); persistSelection(AVATAR_SELECTION_CUSTOM) })
      .catch(() => { setBusy(false); setPreview({ kind: 'unavailable' }) })
  }, [persistSelection, refreshCustomPreview])

  /** 移除自定义形象文件；若当前正在使用自定义则回退默认内置形象。 */
  const removeCustom = useCallback(() => {
    void clearAvatarModel().then(() => {
      setPreview({ kind: 'unavailable' })
      if (selection === AVATAR_SELECTION_CUSTOM) persistSelection(DEFAULT_AVATAR_SELECTION)
    }).catch(() => {})
  }, [persistSelection, selection])

  return <section className={css.section} aria-label={t('appearance.aria')}>
    <h3 className={css.heading}>{t('appearance.heading')}</h3>
    <p className={css.hint}>{t('appearance.hint')}</p>
    <div className={css.grid} role="group" aria-label={t('appearance.group')}>
      {BUILTIN_AVATARS.map(item => (
        <button type="button" key={item.id} className={css.card}
          aria-pressed={selection === item.id} onClick={() => { selectBuiltin(item.id) }}>
          <img src={item.url} alt="" className={css.thumb} draggable={false} loading="lazy" />
          <span className={css.label}>{t(item.labelKey)}</span>
          <span className={css.badge}>{t('appearance.builtin')}</span>
        </button>
      ))}
      <button type="button" className={css.card}
        aria-pressed={selection === AVATAR_SELECTION_CUSTOM} onClick={selectCustom}
        disabled={preview.kind === 'unavailable'}>
        {preview.kind === 'image' && <img src={preview.url} alt="" className={css.thumb} draggable={false} />}
        {preview.kind === 'vrm' && <span className={`${css.thumb} ${css.thumbPlaceholder}`}>3D</span>}
        {preview.kind === 'none' && <span className={`${css.thumb} ${css.thumbPlaceholder}`}>…</span>}
        {preview.kind === 'unavailable' && <span className={`${css.thumb} ${css.thumbPlaceholder}`}>{t('appearance.empty')}</span>}
        <span className={css.label}>{t('appearance.custom')}</span>
      </button>
    </div>
    <div className={css.importRow}>
      <label className={css.importButton}>
        <input type="file" accept=".vrm,model/gltf-binary,image/png,image/jpeg,image/webp,image/gif"
          className={css.fileInput} onChange={importFile} disabled={busy} />
        {busy ? t('appearance.importing') : t('appearance.import')}
      </label>
      {preview.kind !== 'none' && preview.kind !== 'unavailable'
        && <button type="button" className={css.removeButton} onClick={removeCustom} disabled={busy}>{t('appearance.remove')}</button>}
    </div>
    {assistant?.workspace && <WorkspaceSettings assistant={assistant} store={assistant.workspace} />}
    {wakePhrase && <><h3 className={css.heading}>{t('section.voice')}</h3><WakePhraseSettings store={wakePhrase} /></>}
    {reminders && <><h3 className={css.heading}>{t('section.proactive')}</h3><ReminderSettings channel={reminders} /></>}
  </section>
}
