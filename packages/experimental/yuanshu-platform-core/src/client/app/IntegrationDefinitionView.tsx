/** MCP 工具及 HTTP 接口的格式化定义展示，不执行目录中的动作。 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './IntegrationCatalogDialog.module.css'

type T = PropsLocale<'yuanshu.workbench'>['t']

function text(value: unknown): string { return typeof value === 'string' ? value : '' }

function FormatBlock({ title, value }: { readonly title: string; readonly value: unknown }) {
  if (value === undefined || value === null) return null
  return <section className={css.block}><h3>{title}</h3><pre>{JSON.stringify(value, null, 2)}</pre></section>
}

/** 定义按名称、请求、响应和引用 Schema 分区展示，嵌套字段保留缩进。 */
export function IntegrationDefinitionView({ definition, target, t }: {
  readonly definition: Record<string, unknown>
  readonly target: 'knowledge' | 'api'
  readonly t: T
}) {
  const title = target === 'knowledge' ? text(definition.name) : `${text(definition.method)} ${text(definition.path)}`
  const summary = target === 'knowledge' ? '' : text(definition.summary)
  return <article className={css.definition}>
    <header><h2>{title}</h2>{summary && <p>{summary}</p>}
      {text(definition.description) && <p>{text(definition.description)}</p>}</header>
    {target === 'knowledge' ? <>
      <FormatBlock title={t('sync.inputSchema')} value={definition.inputSchema} />
      <FormatBlock title={t('sync.outputSchema')} value={definition.outputSchema} />
    </> : <>
      <dl className={css.metaGrid}>
        <dt>{t('sync.operationId')}</dt><dd>{text(definition.operationId) || '—'}</dd>
        <dt>{t('sync.module')}</dt><dd>{Array.isArray(definition.tags) ? definition.tags.join(', ') : '—'}</dd>
      </dl>
      <FormatBlock title={t('sync.parameters')} value={definition.parameters} />
      <FormatBlock title={t('sync.requestBody')} value={definition.requestBody} />
      <FormatBlock title={t('sync.responses')} value={definition.responses} />
      <FormatBlock title={t('sync.a2ui')} value={definition.a2ui} />
      <FormatBlock title={t('sync.dictionaryFields')} value={definition.dictionaryFields} />
      <FormatBlock title={t('sync.schemas')} value={definition.schemas} />
    </>}
  </article>
}
