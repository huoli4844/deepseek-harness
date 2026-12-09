/** 临时导航队列：按企业身份与对话隔离，过期界面不可调用，不保存业务数据。 */
import { randomUUID } from 'node:crypto'
import type { NavigationCommand, NavigationReceipt, NavigationRequest, NavigationSnapshot } from './model.ts'

interface Entry {
  readonly owner: string
  readonly snapshot: NavigationSnapshot
  readonly time: number
  command?: NavigationCommand
  receipt?: NavigationReceipt
  queuedAt?: number
}
/** 导航队列与界面快照由当前插件实例持有，卸载即释放。 */
export class NavigationStore {
  private readonly entries = new Map<string, Entry>()
  constructor(private readonly now: () => number = Date.now) {}
  /** 只接受同一身份的最新界面快照。 */
  publish(session: string, owner: string, snapshot: NavigationSnapshot): void {
    const previous = this.entries.get(session)
    if (previous && previous.owner !== owner) throw new Error('导航会话身份不一致')
    for (const [id, entry] of this.entries) if (this.now() - entry.time > 300_000) this.entries.delete(id)
    this.entries.set(session, { ...previous, owner, snapshot, time: this.now() })
  }
  /** 界面未在线或身份不匹配时，不把历史入口当作可用权限。 */
  read(session: string, owner: string): Entry {
    const entry = this.entries.get(session)
    if (!entry || entry.owner !== owner || this.now() - entry.time > 45_000) throw new Error('工作台界面未就绪，请先打开工作台')
    if (entry.command && entry.queuedAt !== undefined && this.now() - entry.queuedAt > 30_000) {
      entry.receipt = { id: entry.command.id, state: 'failed', message: '界面未在时限内完成跳转，请检查工作台后重试' }
      delete entry.command
    }
    return entry
  }
  /** 只能排队当前界面已公布的入口，且最多保留一个待处理请求。 */
  open(session: string, owner: string, request: NavigationRequest): NavigationReceipt {
    const entry = this.read(session, owner)
    if (entry.snapshot.blocked) throw new Error('当前有表单或编辑内容，请先处理后再跳转')
    const target = entry.snapshot.targets.find(item => item.id === request.target)
    if (!target || (request.tab && !target.tabs?.some(item => item.id === request.tab))) throw new Error('该页面或页签当前不可访问')
    if (request.projectCode && target.id !== 'project-operations') throw new Error('只有项目管理支持项目定位')
    if (entry.receipt?.state === 'pending') throw new Error('上一条跳转尚未结束，请先查询状态')
    const command = { ...request, id: randomUUID() }
    entry.command = command
    entry.queuedAt = this.now()
    entry.receipt = { id: command.id, state: 'pending', message: '已请求工作台跳转，等待界面确认' }
    return entry.receipt
  }
  /** 接收当前会话客户端对同一请求的结果。 */
  finish(session: string, owner: string, receipt: NavigationReceipt): void {
    const entry = this.read(session, owner)
    if (entry.command?.id !== receipt.id || receipt.state === 'pending') throw new Error('导航回执不匹配')
    entry.receipt = receipt
    delete entry.command
  }
}
