/** 批量任务缓存只写宿主私有目录；无法接收源文件路径，不接触源文件。 */
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { DynamicCreate } from '../yuanshu-equipment-intake/dynamic-catalog.ts'
import type { ImportSheet, ImportView } from '../../business-forms/batch-import.ts'
import { ImportError } from '../../business-forms/batch-import.ts'
import { field } from '../../business-forms/model.ts'

/** 缓存不包含凭据，执行声明仅在宿主保存。 */
export interface ImportJob {
  readonly owner: string
  readonly session: string
  readonly action: DynamicCreate
  readonly sheets: readonly ImportSheet[]
  readonly view: ImportView
  readonly steps?: readonly { readonly action: DynamicCreate; readonly view: ImportView }[]
  readonly activeStep?: number
  readonly planActions?: readonly DynamicCreate[]
}
/** 同一实例的独立任务均以原子替换落盘。 */
export class ImportStorage {
  constructor(private readonly root = join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'yuanshu-workbench', 'batch-import')) {}
  private directory(owner: string) { return join(this.root, createHash('sha256').update(owner).digest('hex')) }
  /** 每次发送前和回执后均持久化，防止重启重复写入。 */
  async save(job: ImportJob): Promise<void> {
    if (!/^[0-9a-f-]{36}$/u.test(job.view.id)) throw new ImportError(400, 'invalid')
    const directory = this.directory(job.owner)
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const temporary = join(directory, `${randomUUID()}.tmp`)
    await writeFile(temporary, JSON.stringify(job), { mode: 0o600, flag: 'wx' })
    await rename(temporary, join(directory, `${job.view.id}.json`))
  }
  /** 只读当前账号缓存；中断时所有已发未确认行保守恢复成待核实。 */
  async load(owner: string): Promise<ImportJob[]> {
    const names = await readdir(this.directory(owner)).catch((error: unknown) => {
      if (field(error, 'code') === 'ENOENT') return []
      throw error
    })
    const jobs: ImportJob[] = []
    for (const name of names.filter(name => /^[0-9a-f-]{36}\.json$/u.test(name))) {
      const raw: unknown = JSON.parse(await readFile(join(this.directory(owner), name), 'utf8'))
      if (!isJob(raw) || raw.owner !== owner) throw new ImportError(500, 'cache')
      const recover = (view: ImportView): ImportView => ({ ...view, running: false, rows: view.rows.map(row =>
        row.state === 'sending' ? { ...row, state: 'uncertain', error: 'uncertain' } : row) })
      const steps = raw.steps?.map(step => ({ ...step, view: recover(step.view) }))
      jobs.push({ ...raw, view: steps?.[raw.activeStep ?? 0]?.view ?? recover(raw.view), ...(steps ? { steps } : {}) })
    }
    return jobs
  }
}
function isJob(raw: unknown): raw is ImportJob {
  const view = field(raw, 'view')
  const steps = field(raw, 'steps'), activeStep = field(raw, 'activeStep')
  const planActions = field(raw, 'planActions'), plan = field(view, 'plan')
  return typeof field(raw, 'owner') === 'string' && typeof field(raw, 'session') === 'string'
    && typeof field(view, 'id') === 'string' && Array.isArray(field(view, 'rows'))
    && Array.isArray(field(view, 'fields')) && Array.isArray(field(raw, 'sheets'))
    && typeof field(field(raw, 'action'), 'operationId') === 'string'
    && (planActions === undefined || Array.isArray(planActions) && planActions.length <= 16
      && planActions.every(action => typeof field(action, 'operationId') === 'string')
      && Array.isArray(plan) && plan.length === planActions.length)
    && (steps === undefined || Array.isArray(steps)
      && steps.length >= 2 && steps.length <= 8
      && typeof activeStep === 'number'
      && Number.isInteger(activeStep) && activeStep >= 0 && activeStep < steps.length
      && steps.every((step: unknown) => typeof field(field(step, 'action'), 'operationId') === 'string'
        && Array.isArray(field(field(step, 'view'), 'rows'))))
}
