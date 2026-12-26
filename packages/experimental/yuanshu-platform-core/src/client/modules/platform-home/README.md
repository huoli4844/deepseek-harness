# 平台首页与项目工作台

平台首页模块同时提供原有分区投影 `PlatformHome` 与独立项目工作台 `ProjectWorkbench`。两者共享 `useProjectHome('project-operations')` 的登录、授权同意、连接轮询与项目分区两段读取流程，只消费宿主同源的 `/yuanshu-workbench/home` 投影数据。

## 页面结构

`ProjectWorkbench` 顶部为七个一级页签：工作台、项目总览、任务与执行、风险与变更、交付与验收、文档与流程、设备工时。

- 工作台：「我的工作台」只读取岗位投影实际返回的 `my_tasks`、`my_task_stats`、`risks`、`gates`、`milestones` 字段并在页签内说明缺失字段，不把项目聚合指标当作个人待办；「项目分析」展示宿主根据项目卡聚合的 `metrics`（项目数、风险数、进度、里程碑、合同/预算/成本与工时）与关注事项，缺失字段显示 `— — —`、状态标签与数据来源，跨项目健康度/毛利与任务趋势按 C 类待接入展示。
- 项目总览：复用项目卡、项目详情页签与阶段模板入口；选中项目后的项目详情页签在「项目概览」后提供「项目里程碑」，按所选项目读取 `projects/{code}/milestones`。
- 任务与执行：「项目任务」「项目门禁」按所选项目读取 `projects/{code}/tasks` 与 `gates`，保留分页、排序与字典解释；任务与门禁行在记录含有效 `id`、项目编码与必填字段时提供更新入口，门禁状态使用 `shaoshi_gate_status` 字典。
- 风险与变更：「项目风险」「项目变更」读取真实项目资源；风险与变更行在记录含有效 `id`、项目编码与必填字段时提供更新入口；「工程变更」核对接口目录后确认仅有路径、响应字段契约未确认，按 B 类展示说明，不伪造变更行。
- 交付与验收：「项目交付」「验收记录」读取 `deliveries` 与 `acceptances`。
- 文档与流程：「项目文档」复用阶段模板浏览器；「受控文档」经资料库同源代理分页读取 `controlled-documents`，仅展示已核实的编号与名称并支持关键字搜索；「SOP 与流程」复用现有项目 SOP，不按中文名称猜测业务流程 key。
- 设备工时：设备工时接口 `projects/{code}/equipment-hours` 尚未在宿主代理开放安全读取，当前页签按 B 类字段待确认展示说明与占位，不展示推算数值、不按人工工时估算。

## 数据与边界

- 项目卡、详情与资源表沿用既有宿主只读代理与 `ProjectManagementDetails` 视图模型；`ManagementResource` 包含 `milestones`、`gates`，里程碑与交付状态使用正式字典解释。
- 已接入的新增与更新写入口复用共享 `BusinessWriteModal` 与 `writeBusinessResource`，经宿主同源写代理提交，需员工确认并等待成功回执后重新读取当前项目资源；提交中禁止重复操作，失败保留输入并显示可读错误（含权限不足）。
- 更新写入口覆盖项目任务（`PUT projects/{code}/tasks/{id}`）、项目风险（`risks/{id}`）、项目变更（`changes/{id}`）、项目门禁（`gates/{id}`）、里程碑（`milestones/{id}`）与交付（`deliveries/{id}`）；新增入口覆盖里程碑（`POST projects/{code}/milestones`）与交付（`POST projects/{code}/deliveries`）。表单字段仅使用已确认的请求字段：任务必填 `name`，风险/变更必填 `title`，门禁必填 `gate_code`、`gate_name`、`gate_seq`，里程碑必填 `name`，交付必填 `deliverables`、`customer_receiver`；缺记录 `id`、项目编码或必填值时该行不提供可点击按钮并在操作列标明「缺少字段」。状态下拉来自正式字典，字典不可用时降级为保留当前原值的文本输入，不编造枚举。
- 验收、工程变更、项目 SOP 与受控文档保持只读，不新增其他写接口或白名单。
- 个人字段缺失或部分缺失时逐项说明，不补零、不编造个人任务/风险/门禁/里程碑。
- 受控文档只读取 `id`、`code`、`name` 与 `total`；版本、状态与更新时间字段待确认前不展示。
- 项目助手通过 `onAskAssistant` 回调由插件面板接入工作台助手会话，页面本身不直接调用助手服务；写操作仅在表格行确认弹窗中执行。
