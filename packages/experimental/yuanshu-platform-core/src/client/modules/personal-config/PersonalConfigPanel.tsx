/** 个人配置纯展示：默认展开 JSON 和真实同步状态，不修改原始 JSON 或执行文件安装。 */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PersonalConfiguration, ConfigurationStatus } from './model.ts'
import { configurationJson } from './viewmodel.ts'
import css from './personal-config.module.css'
const phases = { loading: '正在加载云端配置…', ready: '已加载，修改后自动保存', saving: '正在保存…', saved: '已保存到云端', error: '同步失败' }
/** 设置中的个人配置页，完整 JSON 只读展开，错误保留并提供重试。 */
export function PersonalConfigPanel({ value, status, onRetry }: {
  readonly value: PersonalConfiguration | undefined
  readonly status: ConfigurationStatus
  readonly onRetry: () => void
}) {
  return <section className={css.panel}>
    <div className={css.toolbar}><span role={status.phase === 'error' ? 'alert' : 'status'}>{phases[status.phase]}</span>
      <Button variant="outline" disabled={status.phase === 'saving' || status.phase === 'loading'} onClick={onRetry}>重试同步</Button></div>
    {status.message && <p className={css.hint}>{status.message}</p>}
    <p className={css.hint}>个人页和问答栏设置自动同步。主题与字体使用 Harness 原生外观；旧配置字段保留兼容。技能包与智能体保存使用清单，文件安装仍通过包管理完成。</p>
    <pre className={css.json} aria-label="个人配置 JSON">{configurationJson(value) || '尚未取得个人配置'}</pre>
  </section>
}
