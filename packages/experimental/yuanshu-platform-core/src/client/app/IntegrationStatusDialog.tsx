/**
 * 数据同步状态弹窗：知识库 / 后台接口 / 本地数据库 / 消息中间件的接入状态与手动测试。
 * 只负责展示；状态读取、测试与定时刷新由调用方容器持有，支持原生设置正文。
 */
import { useCallback } from 'react'
import { Button, Checkbox } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal as Modal } from '../shared/BusinessFormModal.tsx'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { IntegrationSnapshot, IntegrationTarget, IntegrationTestTarget } from './integration-api.ts'
import css from './IntegrationStatusDialog.module.css'

/** 把宿主返回的 ISO 时间显示为本地时刻。 */
function checkedTime(value: string | null): string {
  return value === null ? '' : new Date(value).toLocaleTimeString(undefined, { hour12: false, timeZone: 'Asia/Shanghai' })
}

export interface IntegrationStatusDialogProps {
  readonly embedded?: boolean
  readonly open: boolean
  readonly onClose: () => void
  readonly t: PropsLocale<'yuanshu.workbench'>['t']
  readonly snapshot: IntegrationSnapshot | null
  readonly testing: IntegrationTestTarget | null
  readonly syncing: boolean
  readonly failed: boolean
  readonly onTest: (target: IntegrationTestTarget, sync?: boolean) => void
  readonly onDetails: (target: IntegrationTarget) => void
}

/**
 * 渲染接入状态弹窗。
 * @param props - 开关、文案、快照、进行中的测试项与手动测试回调。
 */
export function IntegrationStatusDialog({
  embedded, open, onClose, t, snapshot, testing, syncing, failed, onTest, onDetails,
}: IntegrationStatusDialogProps) {
  const knowledge = snapshot?.knowledge
  const api = snapshot?.api
  const message = snapshot?.message
  const database = snapshot?.database
  const testKnowledge = useCallback(() => { onTest('knowledge') }, [onTest])
  const syncKnowledge = useCallback(() => { onTest('knowledge', true) }, [onTest])
  const detailsKnowledge = useCallback(() => { onDetails('knowledge') }, [onDetails])
  const testApi = useCallback(() => { onTest('api') }, [onTest])
  const syncApi = useCallback(() => { onTest('api', true) }, [onTest])
  const detailsApi = useCallback(() => { onDetails('api') }, [onDetails])
  const testDatabase = useCallback(() => { onTest('database') }, [onTest])
  const ignoreChange = useCallback(() => undefined, [])
  const status = (connected: boolean | undefined) => connected === true ? t('sync.connected') : t('sync.disconnected')
  const lastCheck = (value: string | null | undefined) => value === null || value === undefined
    ? t('sync.never')
    : checkedTime(value)
  // 未连通且有错误码时展示错误码与详情，便于直接定位失败原因。
  const failure = (connected: boolean | undefined, errorCode: string | null | undefined,
    detail: string | null | undefined) => {
    if (connected === true || errorCode === null || errorCode === undefined) return null
    return <p className={css.errorLine}>
      {t('sync.errorCode', { code: errorCode })}
      {detail === null || detail === undefined || detail === ''
        ? null
        : <><span aria-hidden> · </span>{t('sync.errorDetail', { detail })}</>}
    </p>
  }
  const content = <>
    <div className={css.list}>
      <section className={css.row}>
        <div className={css.head}>
          <span className={css.dot} data-connected={knowledge?.connected === true} aria-hidden />
          <strong>{t('sync.knowledge')}</strong>
          <span className={css.state}>{status(knowledge?.connected)}</span>
          <div className={css.actions}>
            <Button variant="outline" disabled={testing !== null}
              onClick={testKnowledge}>
              {!syncing && testing === 'knowledge' ? t('sync.testing') : t('sync.test')}
            </Button>
            <Button variant="outline" disabled={testing !== null}
              onClick={syncKnowledge}>
              {syncing && testing === 'knowledge' ? t('sync.syncing') : t('sync.now')}
            </Button>
            <Button variant="outline" onClick={detailsKnowledge}>{t('sync.details')}</Button>
          </div>
        </div>
        <p className={css.meta}>
          {t('sync.lastCheck')} {lastCheck(knowledge?.checkedAt)}
          <span aria-hidden> · </span>
          {t('sync.tools', { count: String(knowledge?.tools ?? '—') })}
        </p>
        {failure(knowledge?.connected, knowledge?.errorCode, knowledge?.error)}
      </section>

      <section className={css.row}>
        <div className={css.head}>
          <span className={css.dot} data-connected={api?.connected === true} aria-hidden />
          <strong>{t('sync.api')}</strong>
          <span className={css.state}>{status(api?.connected)}</span>
          <div className={css.actions}>
            <Button variant="outline" disabled={testing !== null}
              onClick={testApi}>
              {!syncing && testing === 'api' ? t('sync.testing') : t('sync.test')}
            </Button>
            <Button variant="outline" disabled={testing !== null}
              onClick={syncApi}>
              {syncing && testing === 'api' ? t('sync.syncing') : t('sync.now')}
            </Button>
            <Button variant="outline" onClick={detailsApi}>{t('sync.details')}</Button>
          </div>
        </div>
        <p className={css.meta}>
          {t('sync.lastCheck')} {lastCheck(api?.checkedAt)}
          <span aria-hidden> · </span>
          {t('sync.interfaces', { count: String(api?.operations ?? '—') })}
          <span aria-hidden> · </span>
          {t('sync.paths', { count: String(api?.paths ?? '—') })}
        </p>
        {failure(api?.connected, api?.errorCode, api?.error)}
      </section>

      <section className={css.row} aria-label={t('sync.feishu')}>
        <div className={css.head}>
          <span className={css.dot} data-connected={snapshot?.feishu?.state === 'connected'}
            data-pending={!snapshot?.feishu || snapshot.feishu.state === 'checking'} aria-hidden />
          <strong>{t('sync.feishu')}</strong>
          <span className={css.state}>{snapshot?.feishu?.status ?? t('sync.feishuReading')}</span>
        </div>
        <p className={css.meta}>{snapshot?.feishu?.detail ?? t('sync.feishuDetail')}</p>
      </section>

      <section className={css.row} aria-label={t('sync.database')}>
        <div className={css.head}>
          <span className={css.dot} data-connected={database?.connected === true}
            data-pending={!database || database.state === 'not-ready'} aria-hidden />
          <strong>{t('sync.database')}</strong>
          <span className={css.state}>{!database || database.state === 'not-ready' ? t('sync.databaseNotReady')
            : database.connected ? t('sync.databaseConnected') : t('sync.databaseError')}</span>
          <div className={css.actions}>
            <Button variant="outline" disabled={testing !== null} onClick={testDatabase}>
              {testing === 'database' ? t('sync.testing') : t('sync.testConnection')}
            </Button>
          </div>
        </div>
        <p className={css.meta}>{t('sync.lastCheck')} {lastCheck(database?.checkedAt)}
          <span aria-hidden> · </span>{t('sync.databaseDetail')}
        </p>
        {database?.state === 'failed' && <p className={css.errorLine} role="alert">{t('sync.databaseFailed')}</p>}
      </section>

      <section className={css.row}>
        <div className={css.head}>
          <span className={css.dot} data-connected={message?.connected === true} aria-hidden />
          <strong>{t('sync.message')}</strong>
          <span className={css.state}>{status(message?.connected)}</span>
          <span className={css.pending}>{t('sync.notIntegrated')}</span>
        </div>
      </section>
    </div>

    <div className={css.auto}>
      <Checkbox checked disabled onChange={ignoreChange} label={t('sync.auto')} />
      <small>{t('sync.autoHint')}</small>
    </div>
    {failed ? <p className={css.error}>{t('sync.failed')}</p> : null}
  </>
  if (embedded) return content
  return <Modal maxWidth={520} open={open} title={t('sync.title')} closeLabel={t('close')} onClose={onClose}>{content}</Modal>
}
