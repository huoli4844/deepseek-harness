/** 注册个人页创建与美化技能；创建入口自动加载配套设计流程，不读取业务数据或生成任意样式代码。 */
import type { Context } from '@deepseek-ai/cordis'
import { registerBusinessSkill } from '../plugins/yuanshu-equipment-intake/capability-skill.ts'

/** 两个入口共享同一随包设计流程，按宿主技能注册生命周期卸载。 */
export function registerPersonalPageSkills(ctx: Context, paths: { readonly create: string; readonly design: string }): void {
  const guidance = '个人页使用工作台受控卡片和系统外观，不生成 HTML、CSS、脚本或未知布局参数。'
    + '先按业务目标确定信息顺序，再用当前可用的统计、条形对比或明细卡。'
    + '通过 personal_pages_open_draft 打开草稿，widgets 按员工确认的信息顺序传入；'
    + '工时/人员概览用固定卡，其他数据卡用 data-query，path 来自 yuanshu_api_search 检索的授权只读接口。'
    + 'data-query 的 view 使用 stats/bar/table；aggregate 和 columns 依据真实字段与口径选择，labels 使用正式中文含义。'
    + '分类分布用 bar 并指定 groupBy，或 columns 仅选一个文本字段时自动按该字段计数；数值对比则指定真实数值列，禁止用编号充当指标。宿主自动补卡片 id，非法配置会明确报错。'
    + '统计必须完成授权集合的分页读取，无法完整读取时明确失败，不得把当前页当全部。'
    + '仅加载部分记录时不得报告全量金额或平均值；不把编号当数值指标。'
    + '配套美化流程决定卡片内容与顺序，主题、字号、响应布局由工作台渲染器自动继承当前设置。'
    + '创建草稿前加载 yuanshu-custom-page-create，员工在弹窗内核对数据、预览及确认发布；不自动覆盖已有页面。'
  registerBusinessSkill(ctx, {
    name: 'yuanshu-custom-page-create',
    description: '按工作台风格生成并美化个人动态页面，预览后由本人确认发布。',
    path: paths.create, supportingFiles: [paths.design], rank: 580, guidance,
  })
  registerBusinessSkill(ctx, {
    name: 'yuanshu-page-design',
    description: '个人页面美化：创建个人页或优化草稿时整理布局、选择视图，沿用工作台主题并预览。',
    path: paths.design, rank: 579, guidance,
  })
}
