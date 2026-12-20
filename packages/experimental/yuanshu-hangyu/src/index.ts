/** 航宇插件静态原型路由：提供随包资源；数据库数据由独立登录态代理加载。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-skill'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { COST_ASSETS, MANUFACTURING_ASSETS, inlineCostAssets, inlineManufacturingAssets } from './demo-html.ts'
import { registerCostProxy } from './cost-proxy.ts'
import { registerHangyuQueryTools } from './query/tools.ts'
import { registerHangyuProcessTool } from './process-tool.ts'
import { registerWorkspaceGuidance } from './workspace-guidance.ts'
import { FlowFilesToggle, registerFlowFilesRoutes, registerFlowFilesSection } from './flow-files.ts'
import { registerFlowFilesGuard } from './flow-guard.ts'
import { hostLanguage, type HostLanguage } from './locale.ts'
import { registerOntologyRoutes } from './ontology-route.ts'

/** 插件在 DSH 中的注册名称。 */
export const name = 'yuanshu-hangyu'

const resources: Readonly<Record<string, string>> = {
  '/brain/index.html': 'text/html; charset=utf-8',
  '/brain/brain-i18n-dict.js': 'text/javascript; charset=utf-8',
  '/brain/brain-i18n.js': 'text/javascript; charset=utf-8',
  '/brain/brain-operating-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-operating-ui.js': 'text/javascript; charset=utf-8',
  '/brain/brain-operating.css': 'text/css; charset=utf-8',
  '/brain/brain-executive.js': 'text/javascript; charset=utf-8',
  '/brain/brain-executive-centers.js': 'text/javascript; charset=utf-8',
  '/brain/brain-live.js': 'text/javascript; charset=utf-8',
  '/brain/brain-executive-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-executive-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-risk.js': 'text/javascript; charset=utf-8',
  '/brain/brain-charts.js': 'text/javascript; charset=utf-8',
  '/brain/brain-charts.css': 'text/css; charset=utf-8',
  '/brain/brain-executive.css': 'text/css; charset=utf-8',
  '/brain/brain-order-preview-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-order-preview-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-order-preview-view.js': 'text/javascript; charset=utf-8',
  '/brain/brain-order-preview-progress.js': 'text/javascript; charset=utf-8',
  '/brain/brain-order-preview.js': 'text/javascript; charset=utf-8',
  '/brain/brain-order-preview.css': 'text/css; charset=utf-8',
  '/brain/assets/ai-analysis.svg': 'image/svg+xml; charset=utf-8',
  '/brain/assets/nav-dispatch.svg': 'image/svg+xml; charset=utf-8',
  '/brain/assets/nav-overview.svg': 'image/svg+xml; charset=utf-8',
  '/brain/assets/nav-factory.svg': 'image/svg+xml; charset=utf-8',
  '/brain/assets/nav-equipment.svg': 'image/svg+xml; charset=utf-8',
  '/brain/assets/nav-agents.svg': 'image/svg+xml; charset=utf-8',
  '/brain/assets/safety/camera-wide.mp4': 'video/mp4',
  '/brain/assets/safety/camera-machinery.mp4': 'video/mp4',
  '/brain/assets/safety/camera-packaging.mp4': 'video/mp4',
  '/brain/brain-sync-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-sync-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-attention-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-attention-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-attention.js': 'text/javascript; charset=utf-8',
  '/brain/brain-attention.css': 'text/css; charset=utf-8',
  '/brain/brain-sync.js': 'text/javascript; charset=utf-8',
  '/brain/brain-sync.css': 'text/css; charset=utf-8',
  '/brain/sync.svg': 'image/svg+xml; charset=utf-8',
  '/brain/settings.svg': 'image/svg+xml; charset=utf-8',
  '/brain/brain-manufacturing.js': 'text/javascript; charset=utf-8',
  '/brain/brain-manufacturing-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-manufacturing-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-manufacturing-pages.js': 'text/javascript; charset=utf-8',
  '/brain/brain-manufacturing.css': 'text/css; charset=utf-8',
  '/brain/brain-execution.js': 'text/javascript; charset=utf-8',
  '/brain/brain-equipment-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-equipment-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-equipment-view.js': 'text/javascript; charset=utf-8',
  '/brain/brain-equipment.js': 'text/javascript; charset=utf-8',
  '/brain/brain-equipment.css': 'text/css; charset=utf-8',
  '/brain/brain-agents-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-agents-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-agents-view.js': 'text/javascript; charset=utf-8',
  '/brain/brain-agents.js': 'text/javascript; charset=utf-8',
  '/brain/brain-agents.css': 'text/css; charset=utf-8',
  '/brain/brain-analysis-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-owl-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-schedule-content.js': 'text/javascript; charset=utf-8',
  '/brain/brain-schedule-view.js': 'text/javascript; charset=utf-8',
  '/brain/brain-dispatch-sim.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-catalog.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-factory.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-order-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-order-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-order-view.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-order.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-order.css': 'text/css; charset=utf-8',
  '/brain/brain-neural-analysis.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-view.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural.css': 'text/css; charset=utf-8',
  '/brain/brain-neural-activity.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-monitor.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-panels.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-access-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-access.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-routing.js': 'text/javascript; charset=utf-8',
  '/brain/assets/dispatch-controls.svg': 'image/svg+xml; charset=utf-8',
  '/brain/brain-neural-people.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-hover.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-details.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-windows.js': 'text/javascript; charset=utf-8',
  '/brain/brain-neural-windows.css': 'text/css; charset=utf-8',
  '/brain/brain-analysis-conversation.js': 'text/javascript; charset=utf-8',
  '/brain/brain-analysis-view.js': 'text/javascript; charset=utf-8',
  '/brain/brain-analysis.js': 'text/javascript; charset=utf-8',
  '/brain/brain-analysis.css': 'text/css; charset=utf-8',
  '/brain/brain-analysis-overview.css': 'text/css; charset=utf-8',
  '/brain/assets/nav-analysis.svg': 'image/svg+xml; charset=utf-8',
  '/brain/assets/nav-geo.svg': 'image/svg+xml; charset=utf-8',
  '/brain/brain-execution.css': 'text/css; charset=utf-8',
  '/brain/brain-shell.css': 'text/css; charset=utf-8',
  '/brain/brain-geo.css': 'text/css; charset=utf-8',
  '/brain/brain-geo.js': 'text/javascript; charset=utf-8',
  '/brain/brain-geo-provinces.js': 'text/javascript; charset=utf-8',
  '/brain/brain-dispatch-tokens.css': 'text/css; charset=utf-8',
  '/brain/brain-dispatch-theme.css': 'text/css; charset=utf-8',
  '/brain/brain-workbench.css': 'text/css; charset=utf-8',
  '/brain/brain-safety-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-safety-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-safety-view.js': 'text/javascript; charset=utf-8',
  '/brain/brain-safety.js': 'text/javascript; charset=utf-8',
  '/brain/brain-safety.css': 'text/css; charset=utf-8',
  '/brain/brain-host-theme.css': 'text/css; charset=utf-8',
  '/brain/brain-panel-analysis.css': 'text/css; charset=utf-8',
  '/brain/brain-2026-theme.css': 'text/css; charset=utf-8',
  '/brain/brain-2026-enhance.js': 'text/javascript; charset=utf-8',
  '/brain/brain-panel-analysis-model.js': 'text/javascript; charset=utf-8',
  '/brain/brain-panel-analysis-charts.js': 'text/javascript; charset=utf-8',
  '/brain/brain-panel-analysis.js': 'text/javascript; charset=utf-8',
  '/brain/brain-shell.js': 'text/javascript; charset=utf-8',
  '/brain/brain-prototype.css': 'text/css; charset=utf-8',
  '/brain/brain-prototype-data.js': 'text/javascript; charset=utf-8',
  '/brain/brain-factory.js': 'text/javascript; charset=utf-8',
  '/brain/brain-perspectives.js': 'text/javascript; charset=utf-8',
  '/brain/brain-spatial.js': 'text/javascript; charset=utf-8',
  '/brain/brain-spatial.css': 'text/css; charset=utf-8',
  '/brain/brain-industrial-models.js': 'text/javascript; charset=utf-8',
  '/brain/brain-product.js': 'text/javascript; charset=utf-8',
  '/brain/brain-product.css': 'text/css; charset=utf-8',
  '/brain/brain-enterprise.js': 'text/javascript; charset=utf-8',
  '/brain/brain-enterprise.css': 'text/css; charset=utf-8',
  '/brain/enterprise-campus-reference.png': 'image/png',
  '/brain/enterprise-headquarters.png': 'image/png',
  '/brain/enterprise-shanghai.png': 'image/png',
  '/brain/enterprise-shenyang.png': 'image/png',
  '/brain/enterprise-hefei.png': 'image/png',
  '/brain/china-outline.svg': 'image/svg+xml; charset=utf-8',
  '/cost/index.html': 'text/html; charset=utf-8',
  '/cost/hifi.css': 'text/css; charset=utf-8',
  '/cost/cost.css': 'text/css; charset=utf-8',
  '/cost/hifi.js': 'text/javascript; charset=utf-8',
  '/cost/cost-engine.js': 'text/javascript; charset=utf-8',
  '/cost/qa-engine.js': 'text/javascript; charset=utf-8',
  '/cost/cost-app.js': 'text/javascript; charset=utf-8',
  '/cost/live-data.js': 'text/javascript; charset=utf-8',
  '/manufacturing/index.html': 'text/html; charset=utf-8',
  '/manufacturing/live-data.js': 'text/javascript; charset=utf-8',
  '/manufacturing/scenario-data.js': 'text/javascript; charset=utf-8',
  '/manufacturing/scenario-early.js': 'text/javascript; charset=utf-8',
  '/manufacturing/scenario-late.js': 'text/javascript; charset=utf-8',
  '/manufacturing/order-detail.js': 'text/javascript; charset=utf-8',
  '/manufacturing/order-list.js': 'text/javascript; charset=utf-8',
  '/manufacturing/equipment-detail.js': 'text/javascript; charset=utf-8',
}

/** 按语言选择异常处置技能文件路径。 */
function skillPathFor(language: HostLanguage, zhPath: string, enPath: string): string {
  return language === 'en' ? enPath : zhPath
}

/** 按语言返回技能描述与宿主绑定说明。 */
function skillText(language: HostLanguage): { readonly description: string; readonly binding: string } {
  if (language === 'en') {
    return {
      description: 'Hangyu business anomaly disposal: read equipment, work-order, order, scheduling, and quality evidence for the anomaly object, and call hangyu_business_process step by step to write the swimlane-style business disposal flow; pause when human review is required.',
      binding: 'Host binding: call hangyu_business_process after each completed business step, keeping flow_id unchanged; when human review is needed, write a confirmation event and pause.',
    }
  }
  return {
    description: '航宇业务异常处置：按异常对象读取设备、工单、订单、排程和质量证据，逐步调用 hangyu_business_process 写入泳道式业务处置流程；需要人工核对时暂停。',
    binding: '宿主绑定：每完成一个业务步骤调用 hangyu_business_process，flow_id 原样沿用；需要人工核对时写入 confirmation 事件并暂停。',
  }
}

/** 通过宿主服务发布三个 HTML 演示页及其本地依赖。 */
export function apply(ctx: Context): void {
  registerCostProxy(ctx)
  registerHangyuQueryTools(ctx)
  registerHangyuProcessTool(ctx)
  ctx.inject(['skills'], (scope) => {
    const skillPath = fileURLToPath(new URL('../skills/hangyu-anomaly-disposal/SKILL.md', import.meta.url))
    const englishSkillPath = fileURLToPath(new URL('../skills/hangyu-anomaly-disposal/SKILL.en.md', import.meta.url))
    const skillName = 'hangyu-anomaly-disposal'
    scope.skills.registerProvider(() => ({
      name: skillName,
      async list() {
        const language = hostLanguage(scope)
        const path = skillPathFor(language, skillPath, englishSkillPath)
        await readFile(path, 'utf8')
        const text = skillText(language)
        return {
          complete: true,
          candidates: [{
            name: skillName,
            description: text.description,
            provider: skillName,
            source: 'bundled',
            rank: 610,
            locator: path,
            invocation: { userInvocable: true, modelInvocable: true },
          }],
        }
      },
      async get(candidate, options) {
        const language = hostLanguage(scope)
        const path = skillPathFor(language, skillPath, englishSkillPath)
        const raw = await readFile(path, { encoding: 'utf8', signal: options.signal })
        const { rank: _rank, locator: _locator, ...summary } = candidate
        const text = skillText(language)
        return {
          ...summary,
          description: text.description,
          content: raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '') + '\n\n' + text.binding,
        }
      },
    }))
  })
  registerWorkspaceGuidance(ctx)
  const flowFiles = new FlowFilesToggle()
  // 开关状态异步加载，加载完成前按关闭处理；首次切换后即持久化。
  void flowFiles.load()
  registerFlowFilesRoutes(ctx, flowFiles)
  registerFlowFilesSection(ctx, flowFiles)
  registerFlowFilesGuard(ctx, flowFiles)
  registerOntologyRoutes(ctx)
  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'prefix', path: '/yuanshu-hangyu', auth: 'anonymous',
      async handler(req, res) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { allow: 'GET, HEAD' })
          res.end()
          return
        }
        const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
        const resource = pathname.replace(/^\/yuanshu-hangyu/u, '')
        const contentType = resources[resource]
        if (contentType === undefined) {
          res.writeHead(404)
          res.end()
          return
        }
        try {
          let bytes = await readFile(new URL(`../demo${resource}`, import.meta.url))
          if (resource === '/cost/index.html') {
            const entries = await Promise.all(COST_ASSETS.map(async name => [
              name, await readFile(new URL(`../demo/cost/${name}`, import.meta.url), 'utf8'),
            ] as const))
            bytes = Buffer.from(inlineCostAssets(bytes.toString('utf8'), Object.fromEntries(entries)))
          }
          if (resource === '/manufacturing/index.html') {
            const entries = await Promise.all(MANUFACTURING_ASSETS.map(async name => [
              name, await readFile(new URL(`../demo/manufacturing/${name}`, import.meta.url), 'utf8'),
            ] as const))
            bytes = Buffer.from(inlineManufacturingAssets(bytes.toString('utf8'), Object.fromEntries(entries)))
          }
          res.writeHead(200, {
            'content-type': contentType,
            'content-length': String(bytes.byteLength),
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          })
          res.end(req.method === 'HEAD' ? undefined : bytes)
        } catch (cause) {
          scope.logger.warn('航宇演示资源读取失败', cause)
          res.writeHead(500)
          res.end()
        }
      },
    }), 'yuanshu-hangyu: demo assets')
  })
}
