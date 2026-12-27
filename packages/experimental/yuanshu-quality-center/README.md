# 元枢质量工作台插件

该插件将质量记录、异常和趋势汇总从岗位工作台迁移为 Harness 独立面板。页面包含质量工作台、检验与任务、不合格与异常、闭环与追溯四个页签；质量工作台默认展示当前员工负责或检验的待办事项，并可切换到质量分析查看团队趋势与分布，或切换到「业务流程」按 `quality` 流程标识只读查看后台已发布图谱。闭环与追溯分为到货批次关联、CAPA 与放行两个子页签；质量分析以 C 类待接入占位展示 CAPA 到期/逾期与让步接收批次，不填零。业务台账和个人待办详情都可按当前对象向质量助手提问，插件入口通过 `yuanshuAssistant.request(prompt, 'quality')` 按质量角色打开全局问答浮窗；客户端通过工作台授权代理读取，不直连数据库或携带凭据。

检验记录、不合格品单与质量异常详情在记录字段完整时提供对象级写操作：`PUT /api/v1/apps/shaoshi/inspections/{id}`（权限 `shaoshi.business.quality.inspections:update`，登记检验结论，必填 `arrival_id`、`inspected_qty`）、`PUT /api/v1/apps/shaoshi/ncm-orders/{id}`（权限 `shaoshi.business.quality.exceptions:update`，登记处置，必填 `defective_qty`）和 `PUT /api/v1/apps/shaoshi/quality-exceptions/{id}`（权限 `shaoshi.business.quality.exceptions:update`，更新异常进展，必填 `title`）。写操作经同源白名单代理提交，必须二次确认；提交中禁用重复操作，失败保留弹窗与输入并显示可读错误，成功后显示回执并重新读取质量数据。记录缺少有效数字标识或必填字段时只显示“字段待确认”说明，不提供可点击写按钮；字典字段（检验结论、状态、严重程度）当前按可编辑文本提交原值，不伪造枚举。检验计划、到货批次关联、CAPA 与放行保持只读或占位。

插件入口位于 `src/client/index.ts`，页面容器位于 `src/client/panel.tsx`，页面实现位于本插件 `src/client/modules/quality-center/`；共享组件与数据访问经 `@deepseek-ai/dsh-yuanshu-platform-core/client` 导入。保存、审批或其他写入动作继续遵循后台权限和人工确认规则。

菜单入口作为 Harness 左侧一级菜单直接显示，不再归入旧「业务工作台」分组；原面板标识与数据权限保持不变。
