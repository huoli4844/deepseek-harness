/** 设置数据源组装：通过宿主远程服务和同源代理访问，不管理界面状态。 */
import type { Context } from '@deepseek-ai/cordis'
import type { AgentPresetRow } from '@deepseek-ai/dsh-agent-preset-registry/types'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type { WorkbenchSettingsSource } from './SettingsDialog.tsx'
import { deleteSkillPackage, downloadSkillPackage, fetchSkillPackages, installSkillPackage, uploadLocalSkill, uploadSkillPackageFile } from './skill-store-api.ts'
import { fetchUninstallableSkills, uninstallLocalSkill } from './skill-store-api.ts'
import { downloadRemoteAgent, fetchLocalAgents, fetchRemoteAgents, uninstallLocalAgent, uploadLocalAgent,
  uploadPresetAgent } from './agent-store-api.ts'

/** 仅在远程命名空间确实提供清单方法时读取智能体。 */
function isAgentPresetRemote(value: unknown): value is {
  list: () => Promise<{ ok: boolean; value?: { presets: readonly AgentPresetRow[] } }>
} {
  return typeof value === 'object' && value !== null && 'list' in value && typeof value.list === 'function'
}

/** 为原生设置和岗位工作台复用同一个宿主数据源。 */
export function createSettingsSource(ctx: Context): WorkbenchSettingsSource {
  // 设置弹窗读取后台插件清单；缺少 Remote 服务时由弹窗展示不可用。
  const remote = ctx.get('remote') as {
    pluginManager?: {
      listBundles?: () => Promise<{
        ok: boolean
        value?: readonly {
          name: string
          version?: string
          enabled?: boolean
          installed?: boolean
          availability?: string
          description?: string
        }[]
      }>
    }
    skills?: {
      list?: (input: { sessionId: string }, signal?: AbortSignal) => Promise<{
        ok: boolean
        value?: {
          skills: readonly {
            name: string
            description: string
            modelInvocable: boolean
            path?: string
          }[]
        }
      }>
    }
  } | undefined
  return {
    loadPlugins: async () => {
      const manager = remote?.pluginManager
      if (manager?.listBundles === undefined) return []
      const result = await manager.listBundles()
      if (!result.ok || result.value === undefined) return []
      // 只展示真正可用的包：profile 依赖（installed）与 profile 已选中的随包内置项（enabled）；
      // 安装目录里存在但未选中的可选包不算「已安装插件」。
      return result.value
        .filter(item => item.installed === true || item.enabled === true)
        .map(item => ({
          name: item.name,
          ...(item.version === undefined ? {} : { version: item.version }),
          ...(item.enabled === undefined ? {} : { enabled: item.enabled }),
          installed: item.installed === true,
          ...(item.availability === undefined ? {} : { availability: item.availability }),
          ...(item.description === undefined ? {} : { description: item.description }),
        }))
    },
    loadAgents: async () => {
      const registry: unknown = ctx.get('remote.agentPresets')
      if (!isAgentPresetRemote(registry)) throw new Error('Agent preset roster is unavailable')
      const result = await registry.list()
      if (!result.ok || result.value === undefined) throw new Error('Agent preset roster could not be read')
      return result.value.presets
    },
    loadLocalAgentPackages: () => fetchLocalAgents(),
    loadRemoteAgents: () => fetchRemoteAgents(),
    downloadRemoteAgent: (code: string, version: string) => downloadRemoteAgent(code, version),
    uploadLocalAgent: (code: string) => uploadLocalAgent(code),
    uploadPresetAgent: (id: string) => uploadPresetAgent(id),
    uninstallLocalAgent: (code: string) => uninstallLocalAgent(code),
    loadSkills: async (sessionId?: string) => {
      const skills = remote?.skills
      if (sessionId === undefined || skills?.list === undefined) return []
      const result = await skills.list({ sessionId }, AbortSignal.timeout(15_000))
      if (!result.ok || result.value === undefined) return []
      const uninstallable = new Set(await fetchUninstallableSkills())
      return result.value.skills.map(skill => ({
        name: skill.name,
        description: skill.description,
        modelInvocable: skill.modelInvocable,
        canUninstall: uninstallable.has(skill.name),
        ...(skill.path === undefined ? {} : { path: skill.path }),
      }))
    },
    // 技能包走后端代理，与是否配置 remote 无关；清单与文件操作由宿主转发。
    loadSkillPackages: () => fetchSkillPackages(),
    downloadSkillPackage: (id: string, name: string) => downloadSkillPackage(id, name),
    installSkillPackage: (id: string) => installSkillPackage(id),
    uploadSkillPackage: (file: File) => uploadSkillPackageFile(file),
    // 本机技能直接打包上传，避免用户先手动压缩。
    uploadLocalSkill: (name: string) => uploadLocalSkill(name),
    uninstallLocalSkill: (name: string) => uninstallLocalSkill(name),
    deleteSkillPackage: (id: string) => deleteSkillPackage(id),
    // 新建表单权限校验开关：经宿主同源路由读写，宿主侧权限核对读同一份磁盘状态。
    loadCreatePermissionMode: async () => {
      const response = await fetch('/yuanshu-workbench/create-permission-mode', {
        headers: { authorization: `Bearer ${localStorage.getItem('workbench-client-token') ?? ''}` },
      })
      if (!response.ok) throw new Error(`create-permission-mode ${String(response.status)}`)
      return (await response.json() as { mode?: 'enforce' | 'bypass' }).mode ?? 'enforce'
    },
    saveCreatePermissionMode: async (mode: 'enforce' | 'bypass') => {
      const response = await fetch('/yuanshu-workbench/create-permission-mode', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${localStorage.getItem('workbench-client-token') ?? ''}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ mode }),
      })
      if (!response.ok) throw new Error(`create-permission-mode ${String(response.status)}`)
    },
  }
}
