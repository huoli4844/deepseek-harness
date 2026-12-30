# 元枢经营工作台插件

该插件将经营工作台的岗位简报、决策队列、经营驾驶舱、经营总览、风险协同、专题下钻与经营报告入口注册为 Harness 独立一级面板。目标岗位为总经理及管理类岗位；页面只读使用当前员工、租户与后台权限范围内的数据，不新增写接口或白名单。

## 页面结构

入口位于 `src/client/index.ts`，主面板标识为 `yuanshu-executive-center`，侧栏作为一级菜单显示（排序 25，标签「经营工作台」）。页面容器在 `src/client/Panel.tsx`，按五个页签组织：

- **工作台**：包含「我的工作台」（岗位与范围、每日简报、决策队列；决策队列采用搜索筛选卡与表格（事项名称、来源、事项摘要），保留右侧选中详情）、「经营驾驶舱」（项目运营、财务组合、经营分析汇总、月度销售合同签约额、B/C 档待接入指标）与「业务流程」（复用资料中心的 `RoleBusinessFlow`，不固定流程标识，可只读切换查看后台已发布业务流程图谱；经营数据读取失败时仍可单独打开）。
- **经营总览**：六个业务工作台的可读指标卡、业务流程计数 B 类说明、经营分析汇总与月度销售合同签约额。
- **风险与协同**：跨模块风险、关联任务、待决策事项与 DAG 待审批/人工任务只读列表（通过宿主通用只读查询，需 `system:dag:list` 权限；不提供审批按钮）。
- **专题下钻**：采购、物资、质量、财务、人力、项目六个只读下钻入口，通过布局服务跳转到对应主面板，不复制其他工作台实现。
- **经营报告**：报告模板设计草稿、草稿缺口、A/B/C 口径说明与「请助手生成草稿」入口。

插件通过 `ctx.yuanshuMyWorkContributions` 向「我的工作」提供「审批待办」`items` 待办数据源：只读汇总未完成的 DAG 审批任务与人工任务（需 `system:dag:list` 权限），宿主在概览渲染该区块并在「待办汇总」页统一聚合，点击事项或入口调用 `openPanel('yuanshu-executive-center')` 跳转到经营工作台；权限受限或读取失败时显示对应状态，不提供审批按钮或写操作。

## 数据范围与只读来源

客户端数据层位于 `src/client/source.ts`，只调用元枢宿主已有的同源只读代理；鉴权令牌与当前租户只从 `localStorage` 读取 `workbench-client-token` 与 `yuanshu-active-tenant`，不在界面展示请求地址或原始响应。

| 宿主同源 GET 路径 | 使用字段 | 页面用途 |
| --- | --- | --- |
| `/yuanshu-workbench/identity/profile` | `active_roles[].code/name`、`data_scope.scope_type/department/focus_scope.project_codes/project_count`、`visible_capabilities`、`workbench`、`tenant` | 岗位与范围 |
| `/yuanshu-workbench/home?section=dashboard` | 宿主投影 `rows[].title/detail`（来自岗位简报 `kpis`） | 每日简报 |
| `/yuanshu-workbench/home?section=priorities` | 宿主投影 `rows[].title/detail`（来自决策队列 `items`） | 决策队列、待决策事项 |
| `/yuanshu-workbench/home?section=assistant` | 宿主投影 `items[]` 的 `kind/id/title/code/project/owner/deadline/status` | 跨模块风险、关联任务 |
| `/yuanshu-workbench/home?section=project-operations` | `projects[]` 与 `metrics`（`total/active/completed/riskHigh/riskMedium/overdueMilestones/overdueProjects/avgProgress/milestoneDone/milestoneTotal/budgetTotal/actualTotal/contractTotal/laborHours/laborCost/nextNode`） | 项目运营指标 |
| `/yuanshu-workbench/header-metrics?section=finance` | `finance` 对象（`projectCount/activeProjects/completedProjects/budgetTotal/contractAmount/actualCost/grossMargin/grossMarginRate/paidTotal/committedTotal/forecastTotal/invoicedTotal/laborHours`） | 财务组合指标 |
| `/yuanshu-workbench/business-analysis` | `salesMonths[]`、`customerRecords`、`missingContacts`、`supplierRecords`、`materialRecords`、`pendingSuppliers`、`workCenters`、`taskRecords`、`riskRecords`、`userRecords`、`inventoryRecords` | 业务域总览、经营分析汇总、月度销售签约额 |

各来源独立降级：单个来源返回 401/403 显示「权限受限」，其余非 2xx、非法响应或网络异常显示「读取失败」，不影响其他区域。

## 助手与工作台跳转

- 报告页「请助手生成草稿」经容器回调触发 `ctx.get('yuanshuAssistant')?.request(prompt, 'executive')`，仅在对话中生成草稿，不自动保存或发送。
- 经营总览与专题下钻通过 `ctx.layout.selectPanel(panelId as MainPanelId)` 跳转到 `yuanshu-procurement-center`、`yuanshu-material-center`、`yuanshu-quality-center`、`yuanshu-finance-center`、`yuanshu-human-center`、`yuanshu-project-management`。目标主面板未注册或未启用时返回失败并在页面展示说明。
- 决策队列当前只读取宿主投影的行文本，严重度、截止时间、业务域、推荐动作与来源工作台字段未由宿主投影，因此不展示推断值，跳转按钮保持禁用并说明原因。

## 写入边界

本插件不注册任何写接口、白名单或审批动作，不提供批准、驳回、转派、签字或批示按钮。所有写操作需前往对应业务工作台，在后台权限与人工确认流程下办理。报告保存、订阅、导出接口尚未接入，页面不展示或编造已保存报告。

## 验收示例

- 正常：使用已授权员工登录并打开「经营工作台」，可读到岗位与数据范围、简报指标、决策队列、项目运营与财务组合指标；经营总览可跳转采购工作台；专题下钻可打开目标主面板；经营报告点击助手按钮后按 `executive` 角色打开助手会话。
- 受限：未登录或令牌失效时各区域显示权限受限说明，不显示零值或伪造记录；单个来源失败时其他来源仍可读；目标工作台未启用时点击跳转展示明确失败说明；航宇租户登录时插件不注册入口。

## 未接入与待确认（B/C 档位）

- **B 类（字段或代理待确认）**：`dashboards/{domain}` 的 `domain/tab/items` 枚举、经营总览的跨流程业务流程计数汇总口径、决策队列结构化字段。
- **C 类（暂无接口）**：公司级营业收入、利润、现金流、应收账龄与回款率，报告保存、订阅、导出，总经理专属审批与批示接口。

缺失字段统一显示 `— — —` 与状态标签（A 档「接口就绪 · 待抓样」、B 档「字段待定」、C 档「待接入」）及业务来源，不填零、不使用演示数据。

## 分层与测试

- 领域类型：`src/client/model.ts`、`src/client/view-model.ts`
- 数据层：`src/client/source.ts`、`src/client/parse-*.ts`
- 视图模型：`src/client/viewmodel/`
- 展示层：`src/client/components/`
- 容器：`src/client/Panel.tsx`

测试位于 `tests/`，覆盖同源数据解析与降级、纯函数视图模型、界面渲染与注册回调，不访问真实网络。
