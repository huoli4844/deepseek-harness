/** 航宇插件外壳文案：侧栏入口、运营监控入口模式切换、智慧脑面板与业务页标题。 */

/** 外壳文案英文词典。 */
export const shellEn = {
  'panel.operations': 'Operations monitoring center',
  'panel.delivery': 'Delivery & operations',
  'panel.capacity': 'Capacity & scheduling',
  'panel.quality': 'Quality & rework',
  'panel.equipment': 'Equipment & efficiency',
  'panel.energy': 'Energy management',
  'panel.safety': 'Safety & environment',
  'brain.title': 'YuanShu Brain',
  'brain.back': 'Back to DeepSeek Harness',
  'business.title.live': 'Live monitoring',
  'business.title.simulation': 'Operations simulation',
  'operations.mode.label': 'Monitoring mode',
  'operations.mode.workbench': 'Operations workbench',
  'operations.mode.workbenchHint': 'Daily duty, anomaly triage, and task follow-up',
  'operations.mode.screen': 'Situation display',
  'operations.mode.screenHint': 'Legacy operations monitoring center with the global situation display',
  'operations.demoScenario': 'Demo scenario',
  'operations.noLiveData': 'Not connected to live business data',
} as const

/** 外壳文案中文词典。 */
export const shellZh: Record<keyof typeof shellEn, string> = {
  'panel.operations': '运营监控中心',
  'panel.delivery': '经营与交付',
  'panel.capacity': '产能与排产',
  'panel.quality': '质量与返修',
  'panel.equipment': '设备与效率',
  'panel.energy': '能源管理',
  'panel.safety': '安全与环保',
  'brain.title': '元枢智慧脑',
  'brain.back': '返回 DeepSeek Harness',
  'business.title.live': '运行监控',
  'business.title.simulation': '运营监控仿真',
  'operations.mode.label': '监控模式',
  'operations.mode.workbench': '运营工作台',
  'operations.mode.workbenchHint': '日常值班、异常定位与任务跟进',
  'operations.mode.screen': '态势大屏',
  'operations.mode.screenHint': '原运营监控中心，保留全局态势大屏',
  'operations.demoScenario': '演示场景',
  'operations.noLiveData': '未接入实时业务数据',
}
