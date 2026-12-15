/** 设置数据源组装：通过宿主远程服务和同源代理访问，不管理界面状态。 */
import type { Context } from '@deepseek-ai/cordis'
import type { AgentPresetRow } from '@deepseek-ai/dsh-agent-preset-registry/types'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type { WorkbenchSettingsSource } from './SettingsDialog.tsx'

/** 仅在远程命名空间确实提供清单方法时读取智能体。 */
function isAgentPresetRemote(value: unknown): value is {
  list: () => Promise<{ ok: boolean; value?: { presets: readonly AgentPresetRow[] } }>
} {
  return typeof value === 'object' && value !== null && 'list' in value && typeof value.list === 'function'
}

/** 为原生设置和岗位工作台复用同一个宿主数据源；技能与智能体清单只供个人配置同步使用。 */
export function createSettingsSource(ctx: Context): WorkbenchSettingsSource {
  const remote = ctx.get('remote') as {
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
    loadAgents: async () => {
      const registry: unknown = ctx.get('remote.agentPresets')
      if (!isAgentPresetRemote(registry)) throw new Error('Agent preset roster is unavailable')
      const result = await registry.list()
      if (!result.ok || result.value === undefined) throw new Error('Agent preset roster could not be read')
      return result.value.presets
    },
    loadSkills: async (sessionId?: string) => {
      const skills = remote?.skills
      if (sessionId === undefined || skills?.list === undefined) return []
      const result = await skills.list({ sessionId }, AbortSignal.timeout(15_000))
      if (!result.ok || result.value === undefined) return []
      return result.value.skills.map(skill => ({
        name: skill.name,
        modelInvocable: skill.modelInvocable,
      }))
    },
  }
}
