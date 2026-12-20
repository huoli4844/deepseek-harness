/** 个人配置纯展示：默认展开 JSON 和真实同步状态，不修改原始 JSON 或执行文件安装。 */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { resolveWorkbenchTranslate, type WorkbenchTranslate } from '../../shared/workbench-text.ts'
import type { PersonalConfiguration, ConfigurationStatus } from './model.ts'
import { configurationJson } from './viewmodel.ts'
import css from './personal-config.module.css'
/** 设置中的个人配置页，完整 JSON 只读展开，错误保留并提供重试。 */
export function PersonalConfigPanel({ value, status, onRetry, t: translate }: {
  readonly value: PersonalConfiguration | undefined
  readonly status: ConfigurationStatus
  readonly onRetry: () => void
  readonly t?: WorkbenchTranslate
}) {
  const t = resolveWorkbenchTranslate(translate)
  return <section className={css.panel}>
    <div className={css.toolbar}>
      <span role={status.phase === 'error' ? 'alert' : 'status'}>{t(`personalConfig.phase.${status.phase}`)}</span>
      <Button variant="outline" disabled={status.phase === 'saving' || status.phase === 'loading'} onClick={onRetry}>
        {t('personalConfig.retry')}
      </Button>
    </div>
    {status.message && <p className={css.hint}>{status.message}</p>}
    <p className={css.hint}>{t('personalConfig.hint')}</p>
    <pre className={css.json} aria-label={t('personalConfig.jsonLabel')}>
      {configurationJson(value) || t('personalConfig.empty')}
    </pre>
  </section>
}
