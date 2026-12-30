# 元枢公共中心插件

该插件注册面向全体员工的公共一级页面「我的工作」。页面只读当前员工、租户与后台权限范围内的既有同源代理数据，不新增写接口、白名单或审批动作；航宇租户登录时不注册入口。组织架构与个人中心已迁移到基础分支的独立插件，本包不再注册这两个页面。

## 页面结构

入口位于 `src/client/index.ts`，注册主面板与侧栏入口：

- **我的工作**：主面板 `yuanshu-my-work`，侧栏排序 13，标签「我的工作」。页面分为「概览」「工作台事项」「本机待办」三个页签：概览展示岗位与范围提示、每日简报摘要、待我决策、我的日报、我的周报、近期里程碑、工作台事项、岗位工作方法、我的项目数量与业务工作台快捷入口；工作台事项展示同一工作台投影返回的风险与任务，支持全部/风险/任务筛选、关键词过滤、详情与刷新；本机待办复用基础服务待办卡片，数字人待办提醒打开「我的工作」并定位到本机待办页签。概览与工作台事项共享同一次工作台投影读取，不重复请求。

页面容器位于 `src/client/MyWorkPanel.tsx`，内容组件在 `src/client/components/`。

## 数据范围与只读来源

客户端数据层只调用元枢宿主已有的同源只读代理；鉴权令牌与当前租户只从 `localStorage` 读取 `workbench-client-token` 与 `yuanshu-active-tenant`，不在界面展示请求地址或原始响应。请求期间切换账号或租户时丢弃旧响应，不回显旧身份数据。

| 页面 | 宿主同源请求 | 使用字段 | 页面用途 |
| --- | --- | --- | --- |
| 我的工作 | `GET /yuanshu-workbench/identity/profile` | `active_roles[]`、`data_scope`、`visible_capabilities`、`workbench`、`tenant` | 岗位与范围提示 |
| 我的工作 | `GET /yuanshu-workbench/home?section=dashboard` | `rows[].title/detail` | 每日简报摘要 |
| 我的工作 | `GET /yuanshu-workbench/home?section=assistant` | `items[]` 的 `kind/id/title/code/project/owner/deadline/status` | 风险与任务列表、详情 |
| 我的工作 | `GET /yuanshu-workbench/home?section=calendar` | `rows[].title/detail` | 近期里程碑 |
| 我的工作 | `GET /yuanshu-workbench/home?section=priorities` | `rows[].title/detail` | 待我决策 |
| 我的工作 | `GET /yuanshu-workbench/home?section=position-operations` | `rows[].title/detail` | 岗位工作方法 |
| 我的工作 | `GET /yuanshu-workbench/home?section=project-operations&count=1` | `total` | 我的项目数量 |
| 我的工作 | `GET /yuanshu-workbench/daily-reports/calendar?month=YYYY-MM` | `days[].work_date/status` | 近两月日报保存日期 |
| 我的工作 | `GET /yuanshu-workbench/daily-reports/YYYY-MM-DD` | `report.status`、五段正文、`submitted_at` | 最近一份日报摘要 |
| 我的工作 | `GET /yuanshu-workbench/weekly-reports?period_start=YYYY-MM-DD` | `report.status`、五段正文、`submitted_at` | 本周与上一周周报摘要 |

各来源独立降级：401/403 显示「权限受限」，其余非 2xx、非法响应或网络异常显示「读取失败」，不影响其他区域；缺失字段统一显示 `— — —` 与状态标签及业务来源，不填零、不编造数据。

## 跳转与只读边界

- 「我的工作」快捷入口通过客户端注册注入的 `onOpenWorkbench(panelId)` 调用 `ctx.layout.selectPanel(panelId as MainPanelId)` 跳转到 `yuanshu-procurement-center`、`yuanshu-material-center`、`yuanshu-quality-center`、`yuanshu-finance-center`、`yuanshu-human-center`、`yuanshu-project-management`、`yuanshu-executive-center`；目标工作台未注册或未启用时在页面顶部显示说明。
- 本插件不注册任何写接口、白名单或审批动作；所有写操作需前往对应业务工作台或元枢后台，在权限与人工确认流程下办理。

## 验收示例

- 正常：「我的工作」可读到岗位范围、简报指标、待我决策、我的日报、我的周报、岗位工作方法、可访问项目数量、风险任务与里程碑；筛选风险/任务并查看详情；点击快捷入口打开目标工作台。
- 受限：未登录或令牌失效时各区域显示权限受限说明，不显示零值或伪造记录；单个来源失败时其他来源仍可读；目标工作台未启用时点击跳转显示明确失败说明；切换账号/租户后不显示旧身份数据；航宇租户登录时入口不注册。

## 未接入与待确认

- 「我的工作」跨工作台个人队列聚合待统一接口补齐；当前展示岗位投影与项目运营接口真实返回的简报、待我决策、岗位工作方法、风险任务、里程碑与项目数量，不推断其他工作台待办。

## 分层与测试

- 领域类型：`src/client/model.ts`、`src/client/my-work-model.ts`
- 数据层：`src/client/source-shared.ts`、`src/client/my-work-source.ts`、`src/client/my-work-parse.ts`
- 视图模型：`src/client/viewmodel-utils.ts`、`src/client/my-work-viewmodel.ts`
- 展示层：`src/client/components/`
- 容器：`src/client/MyWorkPanel.tsx`

测试位于 `tests/`，覆盖数据源解析与独立降级、身份切换不回显旧数据、纯函数视图模型、我的工作渲染及注册回调，不访问真实网络。
