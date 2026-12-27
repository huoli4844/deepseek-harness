/** 工作台首页加载状态展示：加载、登录、授权同意、连接中与失败提示；不读取网络或业务数据。 */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectHomeState } from './project-home-model.ts'
import { projectHomeFailureKey } from './use-project-home.ts'
import css from './project-workbench.module.css'

/**
 * 在首页投影就绪前呈现登录、授权、连接与失败状态。
 * @param props - 本地化函数、非就绪状态及重试与打开授权页动作。
 * @returns 对应的状态提示与操作按钮；就绪状态不渲染。
 */
export function ProjectHomeStatus({ t, state, onRetry, onOpenConsent }: {
  readonly t: WorkbenchT
  readonly state: Exclude<ProjectHomeState, { readonly kind: 'ready' }>
  readonly onRetry: () => void
  readonly onOpenConsent: () => void
}) {
  if (state.kind === 'loading') return <p role="status">{t('live.loading')}</p>
  if (state.kind === 'login') return <p role="alert">{t('live.login')}</p>
  if (state.kind === 'connecting') return <>
    <p role="status">{t('live.connecting')}</p>
    <Button onClick={onRetry}>{t('live.retry')}</Button>
  </>
  if (state.kind === 'consent') return <>
    <p role="alert">{t('live.consent')}</p>
    <Button onClick={onOpenConsent}>{t('live.consentOpen')}</Button>
    <Button onClick={onRetry}>{t('live.retry')}</Button>
  </>
  return <>
    <p role="alert">{t(state.kind === 'denied' ? 'live.denied' : projectHomeFailureKey(state))}</p>
    {state.kind === 'failure' && (state.status !== undefined || state.upstream !== undefined || state.detail !== undefined) && <p className={css.statusMeta}>
      {[
        state.status !== undefined ? `${t('live.errorCode')} ${state.status}` : undefined,
        state.upstream !== undefined ? `${t('live.upstreamCode')} ${state.upstream}` : undefined,
        state.detail !== undefined ? state.detail.slice(0, 160) : undefined,
      ].filter(Boolean).join(' · ')}
    </p>}
    <Button onClick={onRetry}>{t('live.retry')}</Button>
  </>
}
