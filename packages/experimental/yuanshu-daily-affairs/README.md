# 元枢日常事务通用插件

该插件注册面向全体员工的公共一级页面「我的工作」，独立承担日常通用事项：概览、常用办理（请购、报销、请假）、待办汇总、工作日历与生效公告。常用办理不依赖采购、财务、人力等岗位插件；写操作只经平台核心白名单代理提交已核对的业务接口，未接入接口与权限受限明确展示。航宇租户登录时不注册入口。

## 页面结构

入口位于 `src/client/index.ts`，注册主面板与侧栏入口：

- **我的工作**：主面板 `yuanshu-my-work`，侧栏排序 13，标签「我的工作」。页面分为「概览」「常用办理」「待办汇总」「工作日历」四个页签：概览展示今日问候、岗位与数据范围、可访问项目与更新时间提示、跨插件待办摘要（仅展示代表事项并可进入待办汇总）、待我决策（默认展示前三项）、工作记录摘要、今日简报与近期里程碑，不再重复展示岗位卡片、快捷入口与各插件独立待办卡片；常用办理展示请购、报销、请假三张办理卡片与「我的请购」「我的报销」列表及生效公告，按当前员工权限决定是否可发起申请，请假在后台补齐通用接口前显示待接入，权限受限时禁用入口并说明原因；待办汇总聚合所有提供待办数据源的业务插件事项（采购、质量、物资等）与内置的工作日「写日报」、每周五「写周报」固定待办（节假日和周末不提示写日报但仍可手动填写提交，周报遇节假日提前到节假日的前一天提醒，并按日报/周报提交状态标记完成），支持按插件筛选、关键词过滤、刷新，点击事项或分组入口直接切换到对应业务工作台；工作日历复用平台共享个人日历能力并按日期聚合工作台里程碑、任务与风险截止以及插件待办与本机待办截止日期，工具栏以图标按钮切换上月/下月并支持点击年份或月份后在滚轮弹窗中选择目标年月，同时标出各日与自然周的日报、周报已提交/草稿/未提交状态以及节假日休息、调休补班标记，直接点击日期格上的日报/周报徽标（或右侧摘要）即可查看已保存内容，并可在弹窗中新建/编辑草稿或提交；本机待办复用基础服务待办卡片并合并在待办汇总页展示，数字人待办提醒打开「我的工作」并定位到待办汇总页签。

页面容器位于 `src/client/MyWorkPanel.tsx`，常用办理容器在 `src/client/affairs/components/DailyAffairsPanel.tsx`，其余内容组件在 `src/client/components/`。

## 数据范围与来源

客户端数据层只调用元枢宿主已有的同源代理与平台核心白名单写代理；鉴权令牌与当前租户只从 `localStorage` 读取 `workbench-client-token` 与 `yuanshu-active-tenant`，不在界面展示请求地址或原始响应。请求期间切换账号或租户时丢弃旧响应，不回显旧身份数据。

| 页面 | 宿主同源请求 | 使用字段 | 页面用途 |
| --- | --- | --- | --- |
| 我的工作 | `GET /yuanshu-workbench/identity/profile` | `active_roles[]`、`data_scope`、`visible_capabilities`、`workbench`、`tenant` | 岗位与范围提示 |
| 我的工作 | `GET /yuanshu-workbench/workbench/briefing` | `greeting`、`kpis[]`、`today[]`、`exceptions[]` | 每日简报、今日事项与异常关注 |
| 我的工作 | `GET /yuanshu-workbench/workbench/decision-queue` | `items[]` 的 `domain/title/severity/deadline/recommendation/evidence/record_code` | 待我决策 |
| 我的工作 | `GET /yuanshu-workbench/workbench/home` | `metrics`、`milestones[]` | 近期里程碑与工作台投影统计 |
| 我的工作 | `GET /yuanshu-workbench/home?section=project-operations&count=1` | `total` | 我的项目数量 |
| 我的工作 | `GET /yuanshu-workbench/daily-reports/calendar?month=YYYY-MM` | `days[].work_date/status` | 近两月日报保存日期 |
| 我的工作 | `GET /yuanshu-workbench/daily-reports/YYYY-MM-DD` | `report.status`、五段正文、`submitted_at` | 最近一份日报摘要 |
| 我的工作 | `GET /yuanshu-workbench/weekly-reports?period_start=YYYY-MM-DD` | `report.status`、五段正文、`submitted_at` | 本周与上一周周报摘要 |
| 我的工作 | `GET /yuanshu-workbench/holidays?year=YYYY` | `data.rests[]`、`data.workdays[]` | 工作日历节假日休息与调休补班标记、周报节假日提前提醒 |
| 常用办理 | `GET /yuanshu-workbench/data-query?path=/api/v1/apps/shaoshi/requisitions&page=1&page_size=50` | `items[]` 的 `id/code/status/purpose/required_date/applicant_user_id/created_at` | 我的请购列表（按 `applicant_user_id` 筛选当前员工） |
| 常用办理 | `GET /yuanshu-workbench/data-query?path=/api/v1/apps/shaoshi/expense-reports` | `items[]` 的 `id/report_no/status/reason/expense_date/currency/created_at` 与归属字段 | 我的报销列表（归属字段缺失时不展示为本人单据） |
| 常用办理 | `GET /yuanshu-workbench/notices/active` | `data[]` 的 `id/title/content/start_time/end_time/creator` | 生效公告 |
| 常用办理 | `POST /yuanshu-workbench/business-write`（`/api/v1/apps/shaoshi/requisitions`） | `requisitionPayload`：`purpose/urgency/required_date/budget_available/remark/items[]` | 发起请购申请 |
| 常用办理 | `POST /yuanshu-workbench/business-write`（`/api/v1/apps/shaoshi/expense-reports`、`/{id}/lines`、`/{id}/submit`） | `expenseReportInput`：`reason/expense_date/currency`；`ShaoshiExpenseLineCreate`：`total_amount/expense_category/description/expense_date/confirm` | 发起报销申请（主单、明细、提交依次完成） |

各来源独立降级：401/403 显示「权限受限」，其余非 2xx、非法响应或网络异常显示「读取失败」，不影响其他区域；缺失字段统一显示 `— — —` 与状态标签及业务来源，不填零、不编造数据。公告由本插件宿主注册的只读代理 `GET /yuanshu-workbench/notices/active` 转发到后台 `/api/v1/notices/active`，要求同源、有效令牌与租户标识。

## 我的工作扩展点

业务插件通过平台基础服务提供的 `ctx.yuanshuMyWorkContributions` 注册我的工作贡献，避免在公共中心硬编码每个插件的数据来源。推荐提供 `items` 待办数据源：宿主统一渲染概览区块并把所有插件事项汇总到「待办汇总」页，单个插件异常由宿主隔离。示例：

```ts
ctx.effect(() => ctx.yuanshuMyWorkContributions.register({
  id: 'procurement-pending',
  title: '采购待办',
  placement: 'main',
  order: 20,
  items: {
    panelId: 'yuanshu-procurement-center',
    openLabel: '打开采购工作台',
    load: signal => loadProcurementPending(signal),
  },
}))
```

`items.load(signal)` 返回 `{ state, items, summary?, loadingText?, emptyText?, deniedText?, failureText? }`；`state` 为 `loading` / `ready` / `denied` / `failure`，受限与失败不伪装成空集合；`items` 每项包含 `id`、`title`、可选 `status`、`summary`、`meta` 与 `tone`。宿主用共享组件 `PluginWorkItems` 在概览渲染区块，并在「待办汇总」页按插件分组统一展示；点击事项或分组入口调用 `openPanel(panelId)` 切换宿主主面板。`placement` 支持 `main`、`side`、`bottom`（默认 `main`），`order` 默认 `100`，越小越靠前；可选 `visible()` 返回 false 时宿主不渲染该贡献、也不纳入待办汇总。重复的 `id`、以及同时缺少 `component` 与 `items` 的注册会直接失败，插件卸载时通过 `ctx.effect` 自动注销。

仍支持仅提供 `component` 的自定义区块：组件收到 `{ refresh, openPanel }`，可自行读取所属插件数据，宿主同样包装标题与错误边界；此类自定义区块不参与待办汇总（需参与汇总时提供 `items`）。权限与加载时机由租户插件运行时控制：只有当前员工、租户和角色被授权加载的业务插件才会执行其 `apply`，因此插件在自己的 `apply` 中注册贡献即可按权限自动出现在我的工作；数据读取遇到 403 或空数据时返回受限状态或空事项，不能伪造事项。其他插件接入时建议使用 `ctx.inject(['yuanshuMyWorkContributions'], scope => scope.effect(() => scope.yuanshuMyWorkContributions.register({ ... })))`，确保基础服务先就绪。`src/client/index.ts` 订阅主面板插槽并把当前已注册的工作台面板传给 `MyWorkPanel`：经营工作台插件未启用时不请求简报、决策队列、工作台首页与里程碑投影，也不展示对应区块与日历截止事项；项目工作台和经营工作台都未启用时不展示可访问项目数量；页首工作台标题只在对应工作台面板已注册时展示。

## 跳转与写入边界

- 「我的工作」快捷入口通过客户端注册注入的 `onOpenWorkbench(panelId)` 调用 `ctx.layout.selectPanel(panelId as MainPanelId)` 跳转到 `yuanshu-procurement-center`、`yuanshu-material-center`、`yuanshu-quality-center`、`yuanshu-finance-center`、`yuanshu-human-center`、`yuanshu-project-management`、`yuanshu-executive-center`；目标工作台未注册或未启用时在页面顶部显示说明。
- 常用办理的写入只经平台核心白名单代理 `POST /yuanshu-workbench/business-write` 提交已核对的业务接口；表单展示字段、二次确认、提交等待与成功回执，失败保留输入并允许重试。报销申请依次创建主单、登记明细并提交，若主单已创建而后续步骤失败，会明确提示已创建单号与未完成步骤，不把部分成功报告为完整成功。审批、付款等动作仍由业务工作台或元枢后台按权限办理。

## 验收示例

- 正常：「我的工作」可读到岗位范围、今日简报、待我决策、我的日报、我的周报、可访问项目数量与里程碑；概览展示跨插件待办摘要并支持点击事项跳转与进入待办汇总；常用办理展示请购、报销、请假三张卡片，具备权限时可打开表单完成二次确认并收到成功回执，「我的请购」「我的报销」仅展示当前员工单据，生效公告展示标题、内容与生效时间；待办汇总以筛选、概览卡片和统一事项表格聚合插件事项与本机待办，支持状态/类型筛选、关键词过滤、本机待办完成删除与插件待办点击跳转；工作日历可查看个人日程、工作台截止事项与待办截止日期，并新增或编辑个人日程。
- 受限：未登录或令牌失效时各区域显示权限受限说明，不显示零值或伪造记录；单个来源失败时其他来源仍可读；未开通报销或请购权限时对应办理按钮禁用并说明原因；报销单列表缺少归属字段时提示无法筛选本人单据；目标工作台未启用时点击跳转显示明确失败说明；切换账号/租户后不显示旧身份数据；航宇租户登录时入口不注册。

## 未接入与待确认

- 「待办汇总」只聚合已注册 `items` 数据源的业务插件；当前已接入采购、质量、物资、财务、人力、项目与经营审批待办，其他插件需按扩展点补充数据源后才会出现在待办汇总。岗位档案、简报、决策队列、首页投影统计、项目运营计数、日报与周报仍来自既有 REST 工作台投影，不推断其他工作台待办，也不依赖线上未发布的 MCP workbench 工具。
- 请假：最新 Swagger 没有通用请假/考勤/加班/出差申请接口，卡片明确显示待接入，不提供虚假表单。
- 请购与报销权限：请购接口要求 `shaoshi.business.procurement.requisitions:list/create`，报销接口要求 `shaoshi.business.finance.payments:list/create/update`；未授予对应权限的员工只能看到受限说明，需要后台补充通用员工自助权限或专用接口。
- 报销列表：`GET /api/v1/apps/shaoshi/expense-reports` 的列表项未在 Swagger 声明具体字段，归属字段缺失时页面提示无法筛选本人单据，需后台补齐字段契约。
- 公告：当前仅调用 `/api/v1/notices/active`，没有已读/未读状态与普通员工公告详情接口。

## 分层与测试

- 领域类型：`src/client/model.ts`、`src/client/my-work-model.ts`、`src/client/my-work-items-model.ts`、`src/client/affairs/affairs-model.ts`
- 数据层：`src/client/source-shared.ts`、`src/client/my-work-source.ts`、`src/client/my-work-parse.ts`、`src/client/work-calendar-report-source.ts`、`src/client/work-calendar-report-editor-source.ts`、`src/client/affairs/affairs-source.ts`、`src/notices/routes.ts`
- 视图模型：`src/client/viewmodel-utils.ts`、`src/client/my-work-viewmodel.ts`、`src/client/my-work-report-viewmodel.ts`、`src/client/my-work-items-viewmodel.ts`、`src/client/affairs/affairs-viewmodel.ts`
- 展示层：`src/client/components/`、`src/client/affairs/components/`
- 容器：`src/client/MyWorkPanel.tsx`、`src/client/MyWorkItemsPanel.tsx`、`src/client/affairs/components/DailyAffairsPanel.tsx`
- 扩展点：平台基础服务 `src/client/my-work-contributions.ts` 与 `src/client/components/MyWorkContributionHost.tsx`

测试位于 `tests/`，覆盖数据源解析与独立降级、身份切换不回显旧数据、纯函数视图模型、我的工作渲染、常用办理权限与提交流程、公告代理路由、扩展区块刷新及注册回调，不访问真实网络。

## Model Experience

### My Work

#### What the model sees

本插件不注册模型工具、提示词或对话消息；`yuanshu-my-work` 面板与常用办理只影响客户端界面。

#### Token effect

页面渲染与办理请求不进入模型上下文，不增加模型 token。

#### KV Cache effect

插件运行不改变会话前缀。

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- 请假接口未接入；请购与报销权限绑定后台岗位权限；报销列表归属字段未在接口契约中声明；公告没有已读/未读状态；「待办汇总」只聚合已注册数据源的业务插件；审批、付款等动作仍在业务工作台或元枢后台办理。
