/** 图片预览展示层：只展示已创建的本地图片地址；不访问文件或网络。 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './FeedbackImagePreview.module.css'

/** 渲染可关闭的大图预览。 */
export function FeedbackImagePreview({ src, name, t, onClose }: {
  readonly src: string
  readonly name: string
  readonly t: PropsLocale<'yuanshu.workbench'>['t']
  readonly onClose: () => void
}) {
  return <div className={css.backdrop} role="dialog" aria-modal="true" aria-label={t('feedback.preview')}
    onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }}>
    <div className={css.dialog}>
      <div className={css.header}><strong title={name}>{name}</strong>
        <button autoFocus type="button" onClick={onClose} aria-label={t('feedback.closePreview')}>×</button>
      </div>
      <img className={css.image} src={src} alt={name} />
    </div>
  </div>
}
