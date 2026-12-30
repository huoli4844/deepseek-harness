# 元枢质量工作台插件

该插件将质量记录、异常和趋势汇总从岗位工作台迁移为 Harness 独立面板。页面包含质量工作台、检验与任务、不合格与异常、闭环与追溯四个页签；质量工作台默认展示当前员工负责或检验的待办事项，我的质量待办采用事项状态/事项类型筛选行、概览卡与统一事项表格布局，保留分组标题、右侧详情与写操作；顶部提供岗位快捷入口（检验记录、检验计划、不合格品单、质量异常、到货批次关联、CAPA 与放行、质量分析）和逾期/临期风险筛选；可切换到质量分析查看团队趋势与分布，关注项可查看明细或进入对应业务台账，或切换到「业务流程」按 `quality` 流程标识只读查看后台已发布图谱。闭环与追溯分为到货批次关联、CAPA 与放行两个子页签；CAPA 到期/逾期与让步接收批次在质量分析中以“暂未开放数据”占位展示，不填零。业务台账和个人待办详情都可按当前对象向质量助手提问，插件入口通过 `yuanshuAssistant.request(prompt, 'quality')` 按质量角色打开全局问答浮窗；客户端通过工作台授权代理读取，不直连数据库或携带凭据。

检验记录、不合格品单与质量异常详情在记录字段完整时提供对象级写操作：`PUT /api/v1/apps/shaoshi/inspections/{id}`（权限 `shaoshi.business.quality.inspections:update`，登记检验结论，必填 `arrival_id`、`inspected_qty`）、`PUT /api/v1/apps/shaoshi/ncm-orders/{id}`（权限 `shaoshi.business.quality.exceptions:update`，登记处置，必填 `defective_qty`）和 `PUT /api/v1/apps/shaoshi/quality-exceptions/{id}`（权限 `shaoshi.business.quality.exceptions:update`，更新异常进展，必填 `title`）。写操作入口固定在详情头部字段之前，待办行标记“可办理”；经同源白名单代理提交，必须二次确认；提交中禁用重复操作，失败保留弹窗与输入并显示可读错误，成功后显示回执并重新读取质量数据。记录缺少有效数字标识或必填字段时只显示“暂不可办理”原因说明，不提供可点击写按钮；字典字段（检验结论、状态、严重程度）当前按可编辑文本提交原值，不伪造枚举。列表分页统一提供上一页、下一页、可点击页码和输入页码跳转，筛选或搜索后回到第一页。界面说明使用业务化表达：检验任务、CAPA 与批次放行面板说明当前可用入口与暂不展示的范围，不使用研发内部用语。检验计划、到货批次关联、CAPA 与放行保持只读或占位。

插件入口位于 `src/client/index.ts`，页面容器位于 `src/client/panel.tsx`，页面实现位于本插件 `src/client/modules/quality-center/`；共享组件与数据访问经 `@deepseek-ai/dsh-yuanshu-platform-core/client` 导入。保存、审批或其他写入动作继续遵循后台权限和人工确认规则。

插件通过 `ctx.yuanshuMyWorkContributions` 向「我的工作」提供「质量待办」`items` 待办数据源：只读取当前员工负责或检验的检验记录、不合格品单与质量异常；宿主在概览渲染该区块并在「待办汇总」页统一聚合，点击事项或入口调用 `openPanel('yuanshu-quality-center')` 跳转到质量工作台。员工身份受限、来源未就绪或没有待办时显示对应状态说明，不展示伪造数量，数据源只读且不执行写操作。

菜单入口作为 Harness 左侧一级菜单直接显示，不再归入旧「业务工作台」分组；原面板标识与数据权限保持不变。
