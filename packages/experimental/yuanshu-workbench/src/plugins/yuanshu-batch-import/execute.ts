/** 人工确认后的受控批量执行；复用单条新增验证链，不连接源文件或数据库。 */
import type { FormLease } from '../yuanshu-business-forms/index.ts'
import { createDynamicRegistry, DynamicValidationError } from '../yuanshu-equipment-intake/dynamic-registry.ts'
import { ReportRequestError } from '../yuanshu-work-records/index.ts'
import { ImportError, importContent, importProblems, type ImportRow } from '../../business-forms/batch-import.ts'
import type { BatchImports } from './runtime.ts'
import type { ImportJob } from './storage.ts'
import { isAnalysisAction } from './analysis-action.ts'

/** 错误写入账号隔离缓存后由界面展示，回执不确定的行禁止自动重试。 */
export async function executeImport(runtime: BatchImports, lease: FormLease, id: string, revision: unknown,
  onFailure: (job: ImportJob) => Promise<void>): Promise<void> {
  if (runtime.busy.has(id)) throw new ImportError(409, 'busy')
  runtime.busy.add(id)
  runtime.cancelled.delete(id)
  try {
    let job = await runtime.get(lease, id)
    if (isAnalysisAction(job.action)) throw new ImportError(409, 'prerequisite')
    if (revision !== job.view.revision) throw new ImportError(409, 'changed')
    if (job.steps?.slice(0, job.activeStep ?? 0).some(step => !step.view.rows.some(row => row.included !== false)
      || step.view.rows.some(row => row.included !== false && row.state !== 'success'))) throw new ImportError(409, 'prerequisite')
    await runtime.authorize(lease, job.action)
    const problems = importProblems(job.view, job.view.rows)
    if (problems.size) throw new ImportError(422, 'validation')
    if (!job.view.rows.some(row => row.included !== false && (row.state === 'pending' || row.state === 'failed'))) {
      throw new ImportError(409, 'empty')
    }
    const { error: _error, ...cleanView } = job.view
    job = await runtime.persist(lease, { ...job, view: { ...cleanView, lastSuccess: 0, revision: job.view.revision + 1 } })
    for (const original of job.view.rows) {
      if (runtime.cancelled.has(id) || runtime.lifetime.signal.aborted) break
      if (original.included === false || original.state !== 'pending' && original.state !== 'failed') continue
      // 每行发送前再验权；租约失效等前置失败不会将未发送行错误标记为不确定。
      try { await runtime.authorize(lease, job.action) }
      catch {
        job = await replace(runtime, lease, job, { ...original, state: 'failed', error: 'access' })
        break
      }
      const signal = AbortSignal.any([runtime.lifetime.signal, AbortSignal.timeout(25_000)])
      const registry = createDynamicRegistry(runtime.forms, runtime.lookup, runtime.api, runtime.lifetime.signal, runtime.access)
      registry.open(lease.session.id, job.action, importContent(job.view, original))
      const draft = registry.pending(lease.session.id)
      if (!draft) throw new ImportError(500, 'invalid')
      job = await replace(runtime, lease, job, { ...original, state: 'sending' })
      try {
        const result = await registry.submit(lease.session.id, lease.credential, {
          id: draft.id, content: importContent(job.view, original),
        }, signal)
        if (!('receipt' in result) || !result.receipt) throw new ImportError(502, 'uncertain')
        const { error: _error, ...row } = original
        job = await replace(runtime, lease, { ...job, view: { ...job.view, lastSuccess: job.view.lastSuccess + 1 } },
          { ...row, overrides: importContent(job.view, original), state: 'success', receipt: result.receipt })
      } catch (error) {
        const uncertain = registry.pending(lease.session.id)?.uncertain === true
          || !(error instanceof ReportRequestError) || error.status >= 500
        const message = error instanceof DynamicValidationError ? error.detail
          : uncertain ? 'uncertain' : error instanceof ReportRequestError ? `HTTP ${error.status}` : 'rejected'
        job = await replace(runtime, lease, job, { ...original, state: uncertain ? 'uncertain' : 'failed', error: message })
        if (uncertain || error instanceof ReportRequestError && [401, 403, 404, 412, 429].includes(error.status)) break
      }
    }
    if (job.view.rows.some(row => row.state === 'failed' || row.state === 'uncertain')) await onFailure(job)
  } finally { runtime.busy.delete(id); runtime.cancelled.delete(id) }
}

async function replace(runtime: BatchImports, lease: FormLease, job: ImportJob, row: ImportRow): Promise<ImportJob> {
  return runtime.persist(lease, { ...job, view: { ...job.view, rows: job.view.rows.map(item => item.id === row.id ? row : item) } })
}
