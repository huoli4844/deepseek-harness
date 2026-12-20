/** 会话运行面板文案：注册到宿主 locale 的中英字典与纯函数默认中文翻译。 */
import { businessEn, businessZh } from './locales-business.ts'
import { evidenceEn, evidenceZh } from './locales-evidence.ts'
import { referenceEn, referenceZh } from './locales-reference.ts'

/** 运行面板在宿主 locale 注册表中的命名空间。 */
export const SESSION_PANEL_NAMESPACE = 'yuanshu.sessionPanel'

const coreEn = {
  'panel.tab.title': 'Run panel',
  'panel.guide.description': 'View session status, agent collaboration, and task progress',
  'panel.sessionMissing': 'The session for the run panel has not loaded yet',
  'conversation.view.label': 'Ontology decision flow',
  'banner.ariaLabel': 'Industrial brain information',
  'banner.title': 'YuanShu industrial AI brain',
  'banner.subtitle': 'Automotive Division · Manufacturing enterprise operations ontology v1.1.17 + manufacturing domain vertical model',
  'banner.ontologyButton': 'Ontology · {count} flows',
  'ontology.loading': 'Loading enterprise ontology…',
  'ontology.loadError': 'Failed to load enterprise ontology',
  'ontology.dialog.browseTitle': 'Enterprise ontology graph',
  'ontology.dialog.liveTitle': 'Live ontology · Enterprise graph',
  'ontology.dialog.closeLabel': 'Close enterprise ontology graph',
  'ontology.dialog.hitTitle': 'Conversation hits',
  'ontology.dialog.simulatedTitle': 'Simulated activation',
  'ontology.listSeparator': ', ',
  'ontology.graph.title': 'Enterprise ontology graph',
  'ontology.invalidNodeCategory': 'Invalid ontology node category',
  'ontology.category.process': 'Process',
  'ontology.category.object': 'Object',
  'ontology.category.state': 'State',
  'ontology.graph.viewLabel': 'Graph view',
  'ontology.graph.hint': 'Drag to rotate · Drag nodes · Scroll to zoom',
  'ontology.graph.hintTitle': 'Drag to rotate the graph, drag nodes to reposition, scroll to zoom, click a node for details',
  'ontology.zoomIn': 'Zoom in',
  'ontology.zoomOut': 'Zoom out',
  'ontology.reset': 'Reset',
  'ontology.categoriesLabel': 'Node categories',
  'ontology.showLabels': 'Labels',
  'ontology.autoRotate': 'Auto-rotate',
  'ontology.searchPlaceholder': 'Search node names',
  'ontology.empty': 'No matching nodes',
  'ontology.nodeStats': '{nodes} nodes · {edges} relations',
  'ontology.simulateNode': 'Simulate activation for this node',
  'ontologyFlow.ariaLabel': 'Ontology decision flow',
  'ontologyFlow.selectFlow': 'Select ontology flow',
  'ontologyFlow.searchPlaceholder': 'Search and locate documents',
  'ontologyFlow.entriesUnit': 'entries',
  'ontologyFlow.pathsUnit': 'business paths',
  'ontologyFlow.autoLayout': 'Auto arrange',
  'ontologyFlow.displaySize': 'Display size',
  'ontologyFlow.fit': 'Fit to view',
  'ontologyFlow.exitFullscreen': 'Exit fullscreen',
  'ontologyFlow.fullscreen': 'Fullscreen',
  'ontologyFlow.export': 'Export',
  'ontologyFlow.loading': 'Loading ontology flows…',
  'ontologyFlow.reload': 'Reload',
  'ontologyFlow.emptyFlows': 'No ontology flows to display',
  'ontologyFlow.emptyNodes': 'No matching document nodes found',
  'ontologyFlow.zoomLabel': 'Graph zoom',
  'ontologyFlow.loadFailed': 'Failed to load ontology flows',
  'ontologyFlow.loginRequired': 'Sign in to view ontology flows',
  'ontologyFlow.httpError': 'Failed to load ontology flows (HTTP {status})',
  'ontologyFlow.invalidResponse': 'Invalid ontology flow response format',
  'ontologyFlow.totalCount': '{total} entries',
  'mention.ariaLabel': 'Ontology flow node notice',
  'mention.prefix': 'Conversation mentions flow node',
  'mention.flowSuffix': ' ({title})',
  'mention.openFlow': 'View flow',
  'mention.dismiss': 'Dismiss',
  'evidence.button': 'Evidence chain',
  'evidence.dialog.ariaLabel': 'Evidence chain',
  'evidence.dialog.title': 'Business evidence chain · Current turn',
  'evidence.dialog.subtitle': 'Derived from the current session trajectory · Read-only',
  'evidence.dialog.close': 'Close evidence chain',
  'evidence.dialog.live': 'Updating live',
  'evidence.dialog.emptyTitle': 'No traceable business evidence',
  'evidence.dialog.emptyBody': 'The current turn has no business dataset, business rule, or business tool retrieval records yet. They will be generated from evidence after a business query starts.',
  'evidence.dialog.bodyLabel': 'Business evidence chain flow',
  'evidence.section.label': 'Business evidence retrieval',
  'evidence.section.hint': 'Ontology, SOP flows, and business datasets are retrieved in parallel, then merged into analysis',
  'evidence.flow.merge': 'Merge inputs',
  'evidence.flow.generate': 'Generate answer',
  'evidence.category.resultsLabel': '{label} retrieval results',
  'evidence.metric.retrieved': 'Retrieved',
  'evidence.metric.adopted': 'Adopted',
  'evidence.analysis.glyph': 'A',
  'evidence.output.glyph': 'O',
  'session.status.idle': 'Idle',
  'session.status.loading': 'Loading',
  'session.status.error': 'Load failed',
  'session.status.running': 'Running',
  'session.status.abnormal': 'Execution error',
  'session.current': 'Current session',
  'network.title': 'Agent collaboration',
  'network.edge.delegate': 'Delegates',
  'activity.metric.activation': 'Ontology activations: {count}',
  'activity.metric.agents': 'Agent calls: {count}',
  'activity.metric.activationPrefix': 'Ontology activations',
} as const

const coreZh: Record<keyof typeof coreEn, string> = {
  'panel.tab.title': '运行面板',
  'panel.guide.description': '查看会话运行状态、智能体协作和任务进度',
  'panel.sessionMissing': '运行面板对应的会话尚未加载',
  'conversation.view.label': '本体决策流程',
  'banner.ariaLabel': '工业大脑信息',
  'banner.title': '元枢工业 AI 大脑',
  'banner.subtitle': '汽车事业部 · 制造企业运营系统本体 v1.1.17 + 制造领域垂直模型',
  'banner.ontologyButton': '本体 {count} 流程',
  'ontology.loading': '正在加载企业本体…',
  'ontology.loadError': '企业本体加载失败',
  'ontology.dialog.browseTitle': '企业本体图谱',
  'ontology.dialog.liveTitle': '实时本体 · 企业图谱',
  'ontology.dialog.closeLabel': '关闭企业本体图谱',
  'ontology.dialog.hitTitle': '对话命中',
  'ontology.dialog.simulatedTitle': '模拟激活',
  'ontology.listSeparator': '、',
  'ontology.graph.title': '企业本体图谱',
  'ontology.invalidNodeCategory': '无效的本体节点类型',
  'ontology.category.process': '过程',
  'ontology.category.object': '对象',
  'ontology.category.state': '状态',
  'ontology.graph.viewLabel': '图谱视图',
  'ontology.graph.hint': '拖动旋转 · 拖动节点 · 滚轮缩放',
  'ontology.graph.hintTitle': '拖动旋转图谱，拖动节点调整位置，滚轮缩放，点击节点查看详情',
  'ontology.zoomIn': '放大',
  'ontology.zoomOut': '缩小',
  'ontology.reset': '复位',
  'ontology.categoriesLabel': '节点类别',
  'ontology.showLabels': '标签',
  'ontology.autoRotate': '自动旋转',
  'ontology.searchPlaceholder': '搜索节点名称',
  'ontology.empty': '没有符合条件的节点',
  'ontology.nodeStats': '{nodes} 个节点 · {edges} 条关系',
  'ontology.simulateNode': '模拟激活此节点',
  'ontologyFlow.ariaLabel': '本体决策流程',
  'ontologyFlow.selectFlow': '选择本体流程',
  'ontologyFlow.searchPlaceholder': '搜索并定位单据',
  'ontologyFlow.entriesUnit': '个入口',
  'ontologyFlow.pathsUnit': '条业务路径',
  'ontologyFlow.autoLayout': '自动排列',
  'ontologyFlow.displaySize': '显示大小',
  'ontologyFlow.fit': '显示大小',
  'ontologyFlow.exitFullscreen': '退出全屏',
  'ontologyFlow.fullscreen': '全屏',
  'ontologyFlow.export': '导出',
  'ontologyFlow.loading': '正在加载本体流程…',
  'ontologyFlow.reload': '重新加载',
  'ontologyFlow.emptyFlows': '暂无可展示的本体流程',
  'ontologyFlow.emptyNodes': '未找到匹配的单据节点',
  'ontologyFlow.zoomLabel': '图谱缩放',
  'ontologyFlow.loadFailed': '本体流程加载失败',
  'ontologyFlow.loginRequired': '请先登录后查看本体流程',
  'ontologyFlow.httpError': '本体流程加载失败（HTTP {status}）',
  'ontologyFlow.invalidResponse': '本体流程响应格式无效',
  'ontologyFlow.totalCount': '共 {total} 条',
  'mention.ariaLabel': '本体流程节点提示',
  'mention.prefix': '对话涉及流程节点',
  'mention.flowSuffix': '（{title}）',
  'mention.openFlow': '查看流程',
  'mention.dismiss': '忽略',
  'evidence.button': '证据链',
  'evidence.dialog.ariaLabel': '证据链',
  'evidence.dialog.title': '业务证据链 · 当前轮次',
  'evidence.dialog.subtitle': '由当前会话真实轨迹归纳 · 只读',
  'evidence.dialog.close': '关闭证据链',
  'evidence.dialog.live': '实时更新中',
  'evidence.dialog.emptyTitle': '暂无可追溯的业务证据',
  'evidence.dialog.emptyBody': '当前轮次还没有业务数据集、业务口径或业务工具检索记录。发起业务查询后会按真实证据动态生成。',
  'evidence.dialog.bodyLabel': '业务证据链流程',
  'evidence.section.label': '业务证据检索',
  'evidence.section.hint': '本体、SOP 流程与业务数据集并行检索，完成后汇入分析',
  'evidence.flow.merge': '汇总输入',
  'evidence.flow.generate': '生成回答',
  'evidence.category.resultsLabel': '{label}检索结果',
  'evidence.metric.retrieved': '已检索',
  'evidence.metric.adopted': '采用',
  'evidence.analysis.glyph': '析',
  'evidence.output.glyph': '出',
  'session.status.idle': '待命',
  'session.status.loading': '加载中',
  'session.status.error': '加载失败',
  'session.status.running': '运行中',
  'session.status.abnormal': '执行异常',
  'session.current': '当前会话',
  'network.title': '智能体协作关系',
  'network.edge.delegate': '委派',
  'activity.metric.activation': '本体激活 {count} 个',
  'activity.metric.agents': '智能体调用 {count} 个',
  'activity.metric.activationPrefix': '本体激活',
}

/** 面板英文文案键集。 */
export const en = { ...coreEn, ...businessEn, ...evidenceEn, ...referenceEn }

/** 面板中文文案键集，与英文键逐项对应。 */
export const zh: Record<keyof typeof en, string> = { ...coreZh, ...businessZh, ...evidenceZh, ...referenceZh }

/** 面板文案键。 */
export type SessionPanelKey = keyof typeof en

/** 面板翻译函数形状，可接受宿主 locale 服务绑定的翻译函数。 */
export type SessionPanelText = (key: SessionPanelKey, params?: Record<string, unknown>) => string

/**
 * 按字典模板替换 `{name}` 占位符。
 * @param template - 含占位符的文案模板。
 * @param params - 占位符取值。
 * @returns 替换后的文案。
 */
function interpolate(template: string, params?: Record<string, unknown>): string {
  if (params === undefined) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match)
}

/**
 * 未注入宿主翻译时使用的中文默认翻译，保持现有中文界面与纯函数测试行为。
 * @param key - 面板文案键。
 * @param params - 占位符取值。
 * @returns 中文文案。
 */
export function translateSessionPanel(key: SessionPanelKey, params?: Record<string, unknown>): string {
  return interpolate(zh[key], params)
}

/** 纯函数与无宿主场景使用的中文默认翻译。 */
export const defaultSessionPanelText: SessionPanelText = translateSessionPanel
