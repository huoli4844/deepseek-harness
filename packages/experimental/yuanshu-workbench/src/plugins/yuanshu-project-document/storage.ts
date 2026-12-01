/** 按已验证账号隔离的本地任务缓存；原子写入，不保存凭证或使用用户输入拼接路径。 */
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DocumentError, property, type DocumentJob } from '../../business-forms/project-document-model.ts'

/** 文件缓存只对当前宿主用户可读写，可在重启后继续打开原草稿。 */
export class DocumentStorage {
  constructor(private readonly root = join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'yuanshu-workbench', 'project-documents')) {}

  private directory(owner: string): string {
    return join(this.root, createHash('sha256').update(owner).digest('hex'))
  }

  /** 原子保存任务，写入完成后才允许执行下一步上传。 */
  async save(job: DocumentJob): Promise<void> {
    if (!/^[0-9a-f-]{36}$/u.test(job.id)) throw new DocumentError(400, 'invalid')
    const directory = this.directory(job.owner)
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const temp = join(directory, `${job.id}.${randomUUID()}.tmp`)
    await writeFile(temp, JSON.stringify(job), { mode: 0o600, flag: 'wx' })
    await rename(temp, join(directory, `${job.id}.json`))
  }

  /** 读取当前账号任务，进程中断时的上传状态保守恢复为结果不明确。 */
  async list(owner: string): Promise<DocumentJob[]> {
    const directory = this.directory(owner)
    const names = await readdir(directory).catch((error: unknown) => {
      if (property(error, 'code') === 'ENOENT') return []
      throw error
    })
    const jobs: DocumentJob[] = []
    for (const name of names.filter(name => /^[0-9a-f-]{36}\.json$/u.test(name)).slice(-100)) {
      const raw: unknown = JSON.parse(await readFile(join(directory, name), 'utf8'))
      if (!isJob(raw) || raw.owner !== owner) throw new DocumentError(500, 'cache')
      jobs.push(raw.stage === 'uploading' ? { ...raw, stage: 'uncertain' } : raw)
    }
    return jobs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }
}

function isJob(value: unknown): value is DocumentJob {
  const stage = property(value, 'stage')
  return typeof property(value, 'id') === 'string' && typeof property(value, 'owner') === 'string'
    && typeof property(value, 'session') === 'string' && typeof property(value, 'templateBytes') === 'string'
    && typeof property(value, 'updatedAt') === 'string' && typeof property(value, 'fileName') === 'string'
    && typeof property(property(value, 'template'), 'hash') === 'string'
    && Array.isArray(property(property(value, 'template'), 'slots'))
    && ['editing', 'generated', 'uploading', 'uploaded', 'failed', 'uncertain'].includes(String(stage))
}
