/** 将宿主已注册的 Agent preset 声明打包为后台版本包；不读取会话或员工数据。 */
import { createHash } from 'node:crypto'
import { zipSync } from 'fflate'
import { AgentStoreError } from './source.ts'

/** 宿主公开的预设定义文档。 */
export interface PresetDocument {
  readonly agentPreset: string
  readonly content: string
  readonly name?: string
  readonly description?: string
}

const SAFE_CODE = /^[a-z][a-z0-9-]{1,80}$/u

/** 根据声明内容生成固定版本和可复现的 ZIP。 */
export function packagePreset(document: PresetDocument, requestedCode: string) {
  if (!SAFE_CODE.test(requestedCode) || document.agentPreset !== requestedCode || document.content.trim() === '') {
    throw new AgentStoreError(400, '宿主智能体预设无法打包')
  }
  const name = document.name?.trim() || requestedCode
  const description = document.description?.trim() ?? ''
  const yaml = `- insert:\n    - id: ${JSON.stringify(`preset-${requestedCode}`)}\n`
    + '      name: "@deepseek-ai/dsh-agent-preset"\n      config:\n'
    + `        id: ${JSON.stringify(requestedCode)}\n        name: ${JSON.stringify(name)}\n`
    + `        description: ${JSON.stringify(description)}\n        plugins:\n`
    + document.content.trimEnd().split('\n').map(line => `          ${line}`).join('\n') + '\n'
  const version = `1.0.0-${createHash('sha256').update(yaml).digest('hex').slice(0, 12)}`
  const manifest = JSON.stringify({ code: requestedCode, name, description, version, entrypoint: 'preset.patch.yml' })
  const encoder = new TextEncoder()
  const archive = zipSync({ 'manifest.json': encoder.encode(manifest), 'preset.patch.yml': encoder.encode(yaml) })
  return { code: requestedCode, name, description, version, manifest, archive }
}
