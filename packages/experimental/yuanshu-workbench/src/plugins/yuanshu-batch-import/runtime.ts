/** 批量任务管理；模型只打开草稿，人工路由才能改副本或执行，源文件始终只读。 */
import { randomUUID } from 'node:crypto'
import type { FormLease, BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { EmployeeAccessStore } from '../../employee-access.ts'
import type { createSwaggerLookup } from '../yuanshu-equipment-intake/swagger-create-catalog.ts'
import type { DynamicCreate } from '../yuanshu-equipment-intake/dynamic-catalog.ts'
import { checkActionAccess } from '../yuanshu-equipment-intake/action-access.ts'
import { ImportError, groupImportRows, importMergedCells, mergeMappingSuggestions, suggestMapping, parseMapping, type ImportRow, type ImportView } from '../../business-forms/batch-import.ts'
import { dynamicPrefill } from '../../business-forms/dynamic-record.ts'
import { field } from '../../business-forms/model.ts'
import { parseImportFile } from './file.ts'
import { ImportStorage, type ImportJob } from './storage.ts'
import { planImport } from './planner.ts'
import { ANALYSIS_ACTION, isAnalysisAction } from './analysis-action.ts'

/** 执行模块依赖此接口，不能绕过归属、缓存和契约校验。 */
export class BatchImports {
  readonly jobs = new Map<string, ImportJob>()
  readonly busy = new Set<string>()
  readonly cancelled = new Set<string>()
  private readonly loads = new Map<string, Promise<void>>()
  readonly lifetime = new AbortController()
  constructor(readonly forms: BusinessForms, readonly lookup: ReturnType<typeof createSwaggerLookup>,
    readonly api: string, readonly access?: Pick<EmployeeAccessStore, 'read'>, private readonly storage = new ImportStorage()) {}
  /** 账号隔离标识不含令牌。 */
  owner(lease: FormLease): string { return `${lease.identity.tenant}:${lease.identity.user}` }
  /** 每次执行重新核对租约、实际授权和完整动作声明，批量不使用联调绕过开关。 */
  async authorize(lease: FormLease, action: ImportJob['action']): Promise<void> {
    this.lifetime.signal.throwIfAborted()
    if (isAnalysisAction(action)) { this.forms.browser(lease.session.id, lease.credential); return }
    const current = await this.lookup.dynamicOperation(action.operationId)
    if (!current || JSON.stringify(current) !== JSON.stringify(action)) throw new ImportError(412, 'changed')
    if (await checkActionAccess(this.forms, lease, this.access, action.permission, false) !== 'permission_granted') throw new ImportError(403, 'access')
    this.forms.browser(lease.session.id, lease.credential)
  }
  /** 已验证账号仅加载自己的任务；不扫描源文件或其他账号。 */
  async load(lease: FormLease): Promise<void> {
    const owner = this.owner(lease)
    let promise = this.loads.get(owner)
    if (!promise) {
      promise = this.storage.load(owner).then((jobs) => { for (const job of jobs) this.jobs.set(job.view.id, job) })
      this.loads.set(owner, promise)
      void promise.catch(() => { this.loads.delete(owner) })
    }
    await promise
    this.forms.browser(lease.session.id, lease.credential)
  }
  /** 原子保存后更新投影；写盘失败时禁止发送下一条。 */
  async persist(lease: FormLease, job: ImportJob): Promise<ImportJob> {
    this.forms.browser(lease.session.id, lease.credential)
    const saved = job.steps ? { ...job, steps: job.steps.map((step, index) => index === job.activeStep
      ? { action: job.action, view: job.view } : step) } : job
    await this.storage.save(saved)
    this.jobs.set(saved.view.id, saved)
    return saved
  }
  /** 校验任务归属，当前账号可在新会话恢复自己的旧任务。 */
  async get(lease: FormLease, id: string): Promise<ImportJob> {
    await this.load(lease)
    const job = this.jobs.get(id)
    if (!job || job.owner !== this.owner(lease)) throw new ImportError(404, 'missing')
    return job
  }
  /** 界面移除成功行，累计数量保留在统计里。 */
  view(job: ImportJob): ImportView {
    const counts = { pending: 0, success: 0, failed: 0, uncertain: 0, sending: 0 }
    for (const row of job.view.rows) if (row.included !== false) counts[row.state]++
    const steps = job.steps?.map(step => ({ title: step.action.title, total: step.view.total,
      selected: step.view.rows.filter(row => row.included !== false).length,
      success: step.view.rows.filter(row => row.included !== false && row.state === 'success').length,
      failed: step.view.rows.filter(row => row.included !== false && row.state === 'failed').length,
      uncertain: step.view.rows.filter(row => row.included !== false
        && (row.state === 'uncertain' || row.state === 'sending')).length }))
    return { ...job.view, counts, selected: job.view.rows.filter(row => row.included !== false).length,
      running: this.busy.has(job.view.id), rows: job.view.rows.filter(row => row.state !== 'success'),
      ...(steps ? { steps, activeStep: job.activeStep } : {}) }
  }
  /** 会话轮询优先恢复本会话未关闭任务。 */
  async pending(lease: FormLease): Promise<ImportView | null> {
    await this.load(lease)
    const job = [...this.jobs.values()].reverse().find(job => job.owner === this.owner(lease)
      && job.session === lease.session.id && !job.view.dismissed)
    return job ? this.view(job) : null
  }
  /** 根据动态目录打开空任务，多候选时返回选择信息而非擅自执行。 */
  async open(lease: FormLease, target: string) {
    return this.openTargets(lease, [target])
  }
  /** 多个明确目标共用源文件，每个步骤仍保留独立映射、结果和人工确认。 */
  async openTargets(lease: FormLease, targets: readonly string[]) {
    if (targets.length > 8 || targets.some(target => !target.trim())) throw new ImportError(400, 'invalid')
    const actions: DynamicCreate[] = []
    for (const target of targets) {
      const matches = await this.lookup.dynamicTargets(target)
      if (!matches) throw new ImportError(503, 'catalog')
      const eligible = matches.filter(action => !action.pathParams?.length && !action.path.includes('{'))
      if (!eligible.length && matches.length) throw new ImportError(422, 'pathParametersRequired')
      if (eligible.length !== 1) return { status: eligible.length ? 'ambiguous' : 'unsupported', target,
        candidates: eligible.map(action => action.title), operations: eligible.map(action => action.operationId) }
      const action = eligible[0]
      if (!action || action.pathParams?.length) throw new ImportError(422, 'pathParametersRequired')
      if (actions.some(existing => existing.operationId === action.operationId)) throw new ImportError(400, 'duplicate')
      await this.authorize(lease, action)
      actions.push(action)
    }
    await this.load(lease)
    if ([...this.jobs.values()].filter(job => job.owner === this.owner(lease) && !job.view.dismissed).length >= 10) throw new ImportError(409, 'busy')
    const id = randomUUID()
    const views: ImportView[] = actions.map(action => ({ id, title: action.title, fields: action.fields.filter(def => !def.unsupported), fileName: '',
      sheets: [], sheet: 0, header: 0, columns: [], mapping: {}, revision: 0, running: false, rows: [], total: 0,
      counts: { pending: 0, success: 0, failed: 0, uncertain: 0, sending: 0 }, lastSuccess: 0, dismissed: false }))
    if (!actions.length) {
      actions.push(ANALYSIS_ACTION)
      views.push({ id, title: ANALYSIS_ACTION.title, fields: [], fileName: '', sheets: [], sheet: 0,
        header: 0, columns: [], mapping: {}, revision: 0, running: false, rows: [], total: 0,
        counts: { pending: 0, success: 0, failed: 0, uncertain: 0, sending: 0 }, lastSuccess: 0, dismissed: false })
    }
    const first = actions[0], view = views[0]
    if (!first || !view) throw new ImportError(400, 'invalid')
    const steps = actions.length > 1 ? actions.map((action, index) => {
      const stageView = views[index]
      if (!stageView) throw new ImportError(400, 'invalid')
      return { action, view: stageView }
    }) : undefined
    await this.persist(lease, { owner: this.owner(lease), session: lease.session.id, action: first, sheets: [], view,
      ...(steps ? { steps, activeStep: 0 } : {}) })
    return { status: 'awaiting-human-file-and-mapping', id }
  }
  /** 从上传字节创建独立副本；无磁盘源路径，不能覆盖上传的原件。 */
  async file(lease: FormLease, id: string, bytes: Uint8Array, name: string, allowCachedFormulas = false): Promise<ImportView> {
    return this.mutate(lease, id, async (job) => {
      if ((job.steps ?? [{ view: job.view }]).some(step => step.view.rows.some(row => row.state !== 'pending' && row.state !== 'failed'))) {
        throw new ImportError(409, 'locked')
      }
      const sheets = parseImportFile(bytes, name, allowCachedFormulas)
      const catalog = await this.lookup.dynamicActions()
      const planned = catalog ? planImport(sheets, catalog, job.action.operationId) : []
      const authorized = [] as typeof planned[number][]
      for (const item of planned) {
        try { await this.authorize(lease, item.action); authorized.push(item) } catch { /* 无权候选不展示。 */ }
      }
      const next = job.steps ? (() => {
        const steps = job.steps.map(step => ({ action: step.action, view: this.layout({ ...job, sheets,
          action: step.action, view: { ...step.view, fileName: name.slice(0, 160) } }, 0, 0).view }))
        const active = steps[job.activeStep ?? 0]
        if (!active) throw new ImportError(400, 'invalid')
        return { ...job, sheets, steps, action: active.action, view: active.view }
      })() : this.layout({ ...job, sheets, view: { ...job.view, fileName: name.slice(0, 160) } }, 0, 0)
      return this.persist(lease, { ...next, planActions: authorized.map(item => item.action),
        view: { ...next.view, plan: authorized.map(item => item.candidate) } })
    })
  }
  private layout(job: ImportJob, sheet: number, header: number): ImportJob {
    const chosen = job.sheets[sheet]
    if (!chosen || !Number.isInteger(header) || header < 0 || header >= Math.min(chosen.rows.length, 50)) throw new ImportError(400, 'layout')
    const columns = chosen.rows[header] ?? []
    const rows: ImportRow[] = chosen.rows.slice(header + 1).flatMap((source, index) => source.some(cell => cell.trim())
      ? [{ id: `${sheet}:${header + index + 2}`, sourceRow: header + index + 2,
        cells: importMergedCells(chosen, header + index + 1), overrides: {}, state: 'pending' }] : [])
    const { groupColumn: _groupColumn, ...view } = job.view
    return { ...job, view: { ...view, sheets: job.sheets.map(sheet => sheet.name), sheet, header, columns,
      formulaCount: chosen.formulaCells?.length ?? 0,
      mapping: suggestMapping(job.view.fields, columns), rows, total: rows.length, revision: job.view.revision + 1 } }
  }
  /** 人工修改映射、选择工作表或编辑失败副本；已有成功行时不允许重选源范围。 */
  async update(lease: FormLease, id: string, raw: unknown): Promise<ImportView> {
    return this.mutate(lease, id, async (job) => {
      if (field(raw, 'revision') !== job.view.revision) throw new ImportError(409, 'changed')
      const action = field(raw, 'action')
      if (action === 'plan') {
        const planActions = job.planActions
        if (!job.sheets.length || !planActions?.length
          || (job.steps ?? [{ view: job.view }]).some(step => step.view.rows.some(row => row.state !== 'pending' && row.state !== 'failed'))) {
          throw new ImportError(409, 'locked')
        }
        const indices: unknown = field(raw, 'indices')
        if (!Array.isArray(indices) || !indices.length || indices.length > 8
          || new Set(indices).size !== indices.length || indices.some((index: unknown) =>
          typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= planActions.length)) {
          throw new ImportError(400, 'invalid')
        }
        const actions = (indices as number[]).map(index => planActions[index]).filter((item): item is DynamicCreate => item !== undefined)
        for (const selected of actions) await this.authorize(lease, selected)
        const steps = actions.map((selected) => {
          const candidate = job.view.plan?.[planActions.findIndex(item => item.operationId === selected.operationId)]
          const sheet = job.sheets.findIndex(item => item.name === candidate?.sheet)
          const view = this.layout({ ...job, action: selected, view: { ...job.view, title: selected.title,
            fields: selected.fields.filter(def => !def.unsupported), rows: [], mapping: {} } },
          sheet < 0 ? 0 : sheet, Math.max(0, (candidate?.header ?? 1) - 1)).view
          return { action: selected, view }
        })
        const first = steps[0]
        if (!first) throw new ImportError(400, 'invalid')
        const { steps: _previousSteps, activeStep: _previousStep, ...base } = job
        return this.persist(lease, { ...base, action: first.action, view: first.view,
          ...(steps.length > 1 ? { steps, activeStep: 0 } : {}) })
      }
      if (action === 'step' || action === 'move') {
        if (!job.steps) throw new ImportError(400, 'invalid')
        const index = field(raw, 'index')
        if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= job.steps.length) {
          throw new ImportError(400, 'invalid')
        }
        if (action === 'step') {
          const selected = job.steps[index]
          if (!selected) throw new ImportError(400, 'invalid')
          await this.authorize(lease, selected.action)
          return this.persist(lease, { ...job, activeStep: index, action: selected.action,
            view: { ...selected.view, revision: selected.view.revision + 1 } })
        }
        if (job.steps.some(step => step.view.rows.some(row => row.state === 'success'
          || row.state === 'uncertain' || row.state === 'sending'))) throw new ImportError(409, 'locked')
        const direction = field(raw, 'direction')
        const destination = direction === 'up' ? index - 1 : direction === 'down' ? index + 1 : -1
        if (destination < 0 || destination >= job.steps.length) throw new ImportError(400, 'invalid')
        const steps = [...job.steps]
        const selected = steps[index], adjacent = steps[destination]
        if (!selected || !adjacent) throw new ImportError(400, 'invalid')
        steps[index] = adjacent; steps[destination] = selected
        const current = job.activeStep ?? 0
        const activeStep = current === index ? destination : current === destination ? index : current
        const active = steps[activeStep]
        if (!active) throw new ImportError(400, 'invalid')
        return this.persist(lease, { ...job, steps, activeStep, action: active.action,
          view: { ...active.view, revision: active.view.revision + 1 } })
      }
      if (action === 'layout') {
        if (job.view.rows.some(row => row.state === 'success' || row.state === 'uncertain')) throw new ImportError(409, 'locked')
        const sheet = Number(field(raw, 'sheet')), header = Number(field(raw, 'header'))
        if (!Number.isInteger(sheet)) throw new ImportError(400, 'layout')
        return this.persist(lease, this.layout(job, sheet, header))
      }
      if (action === 'group') {
        if (job.view.rows.some(row => row.state === 'success' || row.state === 'uncertain' || row.state === 'sending')) {
          throw new ImportError(409, 'locked')
        }
        const column = field(raw, 'column')
        if (typeof column !== 'number' || column >= job.view.columns.length) throw new ImportError(400, 'group')
        const rows = groupImportRows(job.view.rows, column)
        return this.persist(lease, { ...job, view: { ...job.view, rows, groupColumn: column,
          revision: job.view.revision + 1 } })
      }
      const mapping = action === 'mapping' ? parseMapping(job.view.fields, job.view.columns, field(raw, 'mapping'))
        : action === 'suggest' ? mergeMappingSuggestions(job.view.fields, job.view.columns, field(raw, 'mapping')) : job.view.mapping
      if (action !== 'mapping' && action !== 'suggest' && action !== 'edit' && action !== 'include') throw new ImportError(400, 'invalid')
      const rowId = field(raw, 'row_id'), content = field(raw, 'content')
      if (action === 'edit' && (!content || typeof content !== 'object' || Array.isArray(content)
        || Object.entries(content).some(([key, value]) => !job.view.fields.some(def => def.key === key)
          || typeof value !== 'string' || value.length > 8000))) throw new ImportError(400, 'invalid')
      if (action === 'edit' && !job.view.rows.some(row => row.id === rowId && (row.state === 'pending' || row.state === 'failed'))) {
        throw new ImportError(409, 'locked')
      }
      if (action === 'include' && (typeof field(raw, 'included') !== 'boolean'
        || !job.view.rows.some(row => row.id === rowId && (row.state === 'pending' || row.state === 'failed')))) {
        throw new ImportError(409, 'locked')
      }
      const rows = job.view.rows.map((row): ImportRow => {
        if (row.state !== 'pending' && row.state !== 'failed') return row
        if ((action === 'edit' || action === 'include') && row.id !== rowId) return row
        const { error: _error, ...rest } = row
        return { ...rest, state: 'pending', overrides: action === 'mapping' || action === 'suggest'
          ? {} : action === 'edit' && row.id === rowId ? dynamicPrefill(job.view.fields, content) : row.overrides,
        ...(action === 'include' ? { included: field(raw, 'included') === true } : {}) }
      })
      return this.persist(lease, { ...job, view: { ...job.view, rows, mapping, revision: job.view.revision + 1 } })
    })
  }
  /** 恢复不会隐式提交，仍需重新确认映射与剩余行。 */
  async resume(lease: FormLease, id: string) {
    const job = await this.get(lease, id)
    await this.authorize(lease, job.action)
    return this.view(await this.persist(lease, { ...job, session: lease.session.id, view: { ...job.view, dismissed: false } }))
  }
  /** 取消只停止尚未调度的行，不回滚已成功记录、不删除任何文件。 */
  cancel(id: string): void { this.cancelled.add(id) }
  /** 暂存关闭任务；执行期间只能请求停止。 */
  async dismiss(lease: FormLease, id: string): Promise<ImportView> {
    return this.mutate(lease, id, async job => this.persist(lease, { ...job, view: { ...job.view, dismissed: true } }))
  }
  private async mutate(lease: FormLease, id: string, apply: (job: ImportJob) => Promise<ImportJob>): Promise<ImportView> {
    if (this.busy.has(id)) throw new ImportError(409, 'busy')
    this.busy.add(id)
    try { return { ...this.view(await apply(await this.get(lease, id))), running: false } }
    finally { this.busy.delete(id) }
  }
  /** 卸载中止新调度；已发送行落盘标记用于下次核实。 */
  dispose(): void { this.lifetime.abort(); this.jobs.clear(); this.loads.clear() }
}
