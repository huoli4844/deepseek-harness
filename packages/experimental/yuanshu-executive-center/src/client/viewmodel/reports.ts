/**
 * 经营报告视图模型：报告模板、草稿缺口、口径说明与助手提示词。
 *
 * 纯函数，不依赖 React 或网络；未接入的保存与订阅能力显式标为待接入，不编造草稿数据。
 */
import type { ReportsViewModel } from '../view-model.ts'
import { pendingField } from './metrics.ts'

/**
 * 构造经营报告展示模型。
 * @returns 报告模板、草稿占位、口径说明与助手提示词。
 */
export function buildReportsViewModel(): ReportsViewModel {
  return {
    templates: [
      {
        id: 'monthly',
        title: '月度经营摘要',
        status: '设计草稿',
        structure: '指标摘要 / 重大风险 / 项目进展 / 下月关注',
        note: '模板结构为设计草稿，保存、订阅与导出接口待后台确认。',
      },
      {
        id: 'weekly',
        title: '周度项目与风险简报',
        status: '设计草稿',
        structure: '项目进度 / 逾期任务 / 风险与变更 / 待决策事项',
        note: '仅使用当前可读的项目运营、风险与决策投影。',
      },
      {
        id: 'supply-chain',
        title: '质量与供应链复盘',
        status: '待确认口径',
        structure: '质量异常 / 不合格 / 供应商交付风险',
        note: '质量汇总与供应商交付字段未完全由现有宿主端点提供，口径待确认。',
      },
    ],
    draftsPlaceholder: pendingField('not-connected', '报告保存接口（待接入）'),
    draftsNote: '当前未接入报告保存、版本、订阅与导出接口（C 类），页面不展示或编造报告草稿；可使用下方助手入口在对话中生成草稿，人工核对后另行保存。',
    caliber: [
      {
        grade: 'A',
        title: '已接入（宿主只读代理）',
        items: [
          '岗位档案与数据范围',
          '岗位简报 kpis 投影',
          '岗位决策队列投影',
          '工作台风险与任务投影',
          '项目运营汇总（projects / metrics）',
          '财务项目组合汇总',
          '经营分析汇总',
        ],
      },
      {
        grade: 'B',
        title: '字段或代理待确认',
        items: [
          'dashboards/{domain} 的 domain / tab / items 枚举',
          '业务流程计数（business-flows/{key}/counts）',
          '决策队列的严重度、截止时间、业务域与来源工作台字段',
          'DAG 待审批任务与人工任务（岗位权限与字段）',
          '质量汇总指标',
        ],
      },
      {
        grade: 'C',
        title: '待接入',
        items: [
          '公司级营业收入 / 利润 / 现金流',
          '应收账龄 / 回款率',
          '报告保存 / 订阅 / 导出',
          '总经理专属审批 / 批示接口',
        ],
      },
    ],
    prompts: [
      {
        id: 'monthly',
        label: '月度经营摘要',
        prompt: '请基于当前总经理工作台可读取的数据生成月度经营摘要草稿，按指标摘要、重大风险、项目进展、下月关注组织；公司级营业收入、利润、现金流、应收账龄等未接入指标请标注“待接入”，不要编造数值。',
      },
      {
        id: 'weekly',
        label: '周度项目与风险简报',
        prompt: '请基于当前总经理工作台可读取的项目运营、风险与决策队列数据，生成周度项目与风险简报草稿；缺失字段与未接入的流程计数请标注“待接入/字段待定”，不要编造。',
      },
      {
        id: 'supply-chain',
        label: '质量与供应链复盘',
        prompt: '请基于当前总经理工作台可读取的供应商、物料与库存汇总数据生成质量与供应链复盘草稿；质量汇总等未接入字段请明确标注“待接入”，不要编造计数或结论。',
      },
    ],
    assistantNote: '点击后交由元枢智能助手在对话中生成草稿；草稿不会自动保存或发送，需人工核对后另行处理。',
  }
}
