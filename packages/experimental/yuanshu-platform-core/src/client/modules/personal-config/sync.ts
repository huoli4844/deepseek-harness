/** 个人配置串行同步：合并连续编辑、保留失败内容、未知新增结果先查后重试，不依赖 React。 */
import type { PersonalConfiguration, ConfigurationStatus } from './model.ts'
import { stableConfiguration } from './viewmodel.ts'
import type { configurationSource } from './source.ts'
import { defaultWorkbenchTranslate, type WorkbenchTranslate } from '../../shared/workbench-text.ts'
type Source = ReturnType<typeof configurationSource>

/** 每个已绑定账号一个控制器；卸载取消调度，数据源继续执行身份与生命周期校验。 */
export class ConfigurationSync {
  private id: string | undefined
  private value?: PersonalConfiguration
  private saved: string | undefined
  private timer: ReturnType<typeof setTimeout> | undefined
  private pending = false
  private loaded = false
  private stopped = false
  private uncertain = false
  constructor(private readonly source: Source,
    private readonly change: (value: PersonalConfiguration, status: ConfigurationStatus) => void,
    private readonly t: WorkbenchTranslate = defaultWorkbenchTranslate) {}
  private active(): boolean { return !this.stopped }
  private snapshot(): PersonalConfiguration | undefined { return this.value }
  /** 登录读取云端，失败不上传本地默认；恢复待同步修改时明确保留本地内容。 */
  async start(local: PersonalConfiguration): Promise<PersonalConfiguration> {
    const remote = await this.source.load()
    if (this.stopped) throw new Error(this.t('personalConfig.syncStopped'))
    this.id = remote.id
    this.saved = remote.config ? stableConfiguration(remote.config) : undefined
    const cached = this.source.pending()
    this.value = cached ?? remote.config ?? local
    this.loaded = true
    this.change(this.value, { phase: 'ready', ...(cached ? { message: this.t('personalConfig.restoredPending') } : {}) })
    return this.value
  }
  /** 设置更改即时缓存，短时间内只提交最新快照。 */
  update(value: PersonalConfiguration): void {
    if (this.stopped || !this.loaded || !this.source.same()) return
    this.value = value
    if (stableConfiguration(value) === this.saved) return
    try { this.source.cache(value) } catch {
      this.change(value, { phase: 'error', message: this.t('personalConfig.cacheFailed') }); return
    }
    this.change(value, { phase: 'ready', message: this.t('personalConfig.modifiedPending') })
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => { void this.flush() }, 600)
  }
  /** 保存失败不丢失内容；人工或网络恢复重试时先核对不确定的新增结果。 */
  async flush(): Promise<void> {
    if (this.stopped || this.pending || !this.loaded || !this.value || !this.source.same()) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = undefined
    this.pending = true
    try {
      if (this.uncertain && !this.id) {
        const remote = await this.source.load()
        this.id = remote.id
        this.uncertain = false
      }
      while (this.active() && this.snapshot() && stableConfiguration(this.snapshot()) !== this.saved) {
        const value = this.value
        const serialized = stableConfiguration(value)
        this.change(value, { phase: 'saving' })
        if (!this.id) this.uncertain = true
        const id = await this.source.save(this.id, value)
        if (!this.active()) return
        this.id = id; this.uncertain = false; this.saved = serialized
        if (stableConfiguration(this.value) === serialized) {
          this.source.cache(undefined)
          this.change(value, { phase: 'saved' })
        }
      }
    } catch (error) {
      if (this.active() && this.snapshot()) this.change(this.value, { phase: 'error',
        message: error instanceof Error ? error.message : this.t('personalConfig.saveFailed') })
    } finally { this.pending = false }
  }
  /** 释放定时任务；未完成修改已在每次编辑时保存本地，禁止在卸载时改写其他账号。 */
  stop(): void { this.stopped = true; if (this.timer) clearTimeout(this.timer) }
}
