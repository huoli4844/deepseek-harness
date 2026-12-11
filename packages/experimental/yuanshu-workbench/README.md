---
description: "Use the Shaoshi workbench to review a role-aware assistant inbox, position dashboards and shared work views."
kind: "package-bundle"
---

# @deepseek-ai/dsh-yuanshu-workbench

English | [中文](README.zh.md)

## Summary

Inside DSH Web, this bundle provides a role-aware assistant inbox, position dashboards, project operations, workgroups and schedule actions. It includes KPI-led scenarios and daily methods for 18 positions and company management. Dashboards and collaboration records remain browser-local demonstrations. The native assistant can discover permitted YuanShu tools through employee MCP. **My tasks** and **Calendar** use YuanShu's authenticated REST API through the DSH Host proxy, following the `.env` local or remote API selection.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

### Connect an employee account

Set `mcp.url` and `mcp.clientId` on the `yuanshu-workbench` plugin row for a single-account DSH Host. Register the exact DSH origin plus `/mcp/oauth/callback/56a411dab576919cbca52fcfee03f1a34ff9b37d4858c71c781c9005942ac59f` in YuanShu. Add the client ID under the tenant ID in YuanShu's `client_mcp.preauthorized_clients`. Open Plugins → YuanShu workbench → Sign in to YuanShu. After browser login the registered client receives read access without a separate consent click. Other clients continue through explicit consent. The current authorization page requires a login that completes without an MFA or CAPTCHA challenge.

For the source checkout, copy the root `.env.example` to `.env`. The Web login server, workbench MCP client, and business-data proxy use the YuanShu cloud deployment configured by `YUANSHU_REMOTE_API_URL` and `YUANSHU_REMOTE_MCP_URL`. `YUANSHU_MCP_STARTUP_TIMEOUT_MS` limits each MCP connection attempt and initial tool discovery independently of API and tool-call requests; it defaults to `30000` ms, while `requestTimeoutMs` defaults to `90000` ms.

In connected mode, Today’s work, Position dashboard, Project operations, Business priorities, and Work methods continue to use the employee MCP projection. My tasks and Calendar read and write the personal task, calendar, and event REST resources through the Host proxy. Notifications are merged into the To-dos page. Workgroups and files show a missing source message until a platform data source is connected.

After sign-in, the Host concurrently loads the employee's active-tenant roles and effective permissions from `GET /api/v1/user/me`, indexes the cloud Swagger operations, and refreshes the MCP tool catalog when the authorized connection is ready. The assistant can search the Swagger catalog and check permissions from a bound employee session. Swagger discovery reports documented operations. Saving requires a workbench action and backend authorization. When a business request fails, the Host reuses an MCP catalog fetched within five minutes or coalesces concurrent refreshes after expiry.

My Profile reads the signed-in employee's assignments through the Host using `GET /api/v1/user-positions?user_id=…`. It displays the current position's description, using `GET /api/v1/positions/all` when the assignment does not include it. The permissions section filters the loaded catalog by name or code and preserves the path to matching permissions.

Employees with equipment write access can open equipment intake from the ledger or the [equipment registration skill](skills/yuanshu-business-record-create/SKILL.md). The form accepts a UTF-8 CSV or TSV sheet and checks equipment codes and serial numbers using the current tenant's equipment list. A person reviews the fields and clicks Save before the Host sends any create request. Failed rows remain editable after an explicit rejection, and rows with verified receipts are skipped on retry. Implementation and permission boundaries are documented in [Work records](docs/work-records.md).

The cumulative budget category chart in Budget and Cost is an isolated A2UI v1.0 React renderer pilot. Its fixed local catalog accepts only category names and amounts derived from the employee-authorized budget query. The existing monthly drilldown and human-reviewed business forms retain their current renderers. The pilot performs no business write and does not accept agent-supplied components or actions.

Workbench charts show category or date and full values immediately on hover. Line and column trends use whole-column hit areas, including zero values; ring charts show counts and shares, and multi-series trends show the corresponding series together. Tooltips follow the pointer, use the system theme, and preserve existing drilldown clicks.

Personal page creation automatically includes the bundled [page design skill](skills/yuanshu-page-design/SKILL.md) to select statistics, comparisons, and detail cards before the employee previews and publishes. The skill is also available on its own. Preview and published pages share a responsive card layout, inherit the current workbench theme and type scale, and center statistic labels and values. The skill does not generate arbitrary styling code or expand data access.

Employees with customer write access can use the same skill to register customers. When they confirm that the chat details should be used, the workbench opens an editable prefilled form. It checks customer codes against the current tenant's list and saves through the cloud customer API (`POST /api/v1/apps/shaoshi/customers`) under the employee's permissions. An explicit rejection keeps the form open with its inputs.

The same skill can prepare a project sales contract draft from the current conversation. The form checks the project and resolves the customer within the current tenant before saving through `POST /api/v1/apps/shaoshi/projects/{code}/contracts`. The cloud service checks write access on save. The API does not accept a custom contract number. Clear a proposed number only if the service's number is acceptable. A verified receipt includes the assigned number.

The same business form skill opens project creation for employees with project write access. The form requires a project code and name. Saving checks the code and calls `POST /api/v1/apps/shaoshi/projects` with the employee's current tenant credentials. If the response only supplies an ID or success code, the form reads the project back by code before reporting success.

### Preview from this checkout

After building the checkout, run the Web profile from the root of the `dev` branch. The source launcher adds the workbench bundle before applying your Web profile patches.

```sh
pnpm run build
pnpm dsh web
```

Open the local entry URL printed by DSH. Loading the plugin opens **YuanShu workbench** on **Today’s work**, with only its own navigation and content visible. The page surfaces the next action and its reason for the selected role; **Position dashboard** opens charts and comparisons. Return to the original DSH interface with the workbench footer button; the current Session remains selected. Demo records persist in this browser profile across page refreshes and plugin reloads; clearing site data removes them.

The right-hand conversation places the workspace switcher above the input box, aligned to its right edge. Its menu opens upward and supports switching workspaces, opening their conversations, and creating a workspace.

Contract management opens project cards by default, supports server-side search and switching to the contract list, and shows project financial summaries with contract details. Gross profit uses the cloud project finance summary; its overall margin is weighted by project revenue. Missing financial values remain unavailable. Statistic cards center both their labels and values.

### Employee daily report workflow

Target users are employees preparing their own daily report, including technical and management positions that require reporting. The assistant reads only the current employee's verified active workbench conversations for the Beijing business day. It cannot use this workflow to query another employee's reports or company financial summaries. The employee skill contains business procedure only; runtime tool bindings, field contracts and backend access belong to the Host plugin.

The report editor explicitly binds the versioned local `edit.v1` template. It preserves an existing employee-edited draft, focuses the first editable field, keeps the title and footer fixed, and scrolls the body. The model supplies allowlisted content; only the employee's Save draft or Confirm submission action can write through this workflow.

| Method and backend path | Employee scope and action |
| --- | --- |
| `GET /api/v1/apps/deepseek-harness/daily-reports/schema` | Validated current employee and tenant; authorized report fields |
| `GET /api/v1/apps/deepseek-harness/daily-reports/{date}` | Read the current employee's report for a business date |
| `PUT /api/v1/apps/deepseek-harness/daily-reports/{date}` | Human-confirmed final content; versioned draft save or atomic submission |

Browser requests use the same-origin `/yuanshu-workbench/daily-report-runtime` Host routes. The Host uses the employee's current credentials against the configured local business service. No plugin or skill script connects to the business database.

Acceptance examples: preparing a report opens an editable draft without writing; confirming after editing persists the final employee text. A different employee or tenant cannot claim the conversation or read its draft. A submitted report refuses edits. A lost save response retains the same request for retry and never displays unconfirmed success. Migration `0009_daily_work_reports.sql` must be run by the backend maintenance process before live use; it is not applied at startup.

### What you can try

In Time entry, select a project to view and update work hours. In Weekly report registration, select a project and a Beijing calendar week, save a draft, and submit it to lock the report. The approved-hours summary links to the selected project's time entries for that week. Saving and submitting require a trusted YuanShu gateway identity. The weekly report service also requires the database migration.

The Customer resources and Supplier management tables keep row actions fixed on the right during horizontal scrolling. Their audit timestamps are displayed in Beijing time (`Asia/Shanghai`).

Submit customer or supplier search filters to query the business backend. Choose a supplier category from the current tenant's categories. Click a data column header to sort the full result set before pagination. The archive total sits before the pagination controls, which show the matching page count. In a desktop development run, request diagnostics go to the launcher log.

In the project operations view, expand ECN-204 and select **Prepare DSH analysis draft**. DSH adds the demo evidence and your constraints to the current or most recent workspace’s new conversation draft. Review it before sending. Once sent, the standard DSH session tracks any native Subagents it starts.

In **Project manager → Today’s work**, open **Review risk** to rehearse MS-017. Generate the mock analysis, approve the recommended plan, simulate dispatch, and accept the simulated replies. The closed case and decision record remain under tracking. The alert, evidence IDs and allowed transitions live in the milestone mock; connect them to authorized platform reads and commands when replacing the simulation.

- Positions have six charts; company management and the vehicle business president have eight: trends, progress, business mix, plan comparison, weekly completions and risk matrices, plus management collections and resource coverage. New charts open raw data details and a related task.
- Switch all 19 position views: the assistant inbox and position dashboard adapt to the selected role, while shared navigation stays available. Company management and the vehicle business president can open the position responsible for a summarized risk.
- Review company priorities with synthetic values, sources, owners and next actions; the list opens on work assigned to the active position, with a switch to the full company list and its KPI workflows.
- Run a local assistant-workflow simulation with a four-step plan, source and KPI evidence, cross-position review, an editable recommendation and a human approval step. Confirmation updates only the associated browser-local demo work item.
- Save a position-specific assistant preference in the browser profile and review it beside the method, source evidence and proposed action for each run.
- Open any KPI-led scenario for a position; the assistant opens its typical task, applies that role's method, and prepares a draft for review. Each position also has three frequent work scenarios with visible four-step SOP flows and a direct assistant action.
- Today’s work puts the assistant’s top recommendation and its reason first, then lists other decisions, reviews and incoming deliveries. Actions open the associated SOP, delivery request or exact project record. Open the common work scenes to see when to start and what to deliver. Waiting and completed work and KPI scenarios are available below.
- Resume saved work from Today’s work: the selected position, SOP step, draft materials and handoff note remain available after navigating away or reloading this browser profile.
- All 57 role-task pairs have a suggested method, task-specific inputs, deliverables and acceptance criteria. Materials, analysis, results and review include method guidance, editable evidence notes and self-checks; saved versions include execution snapshots. The method library opens the corresponding task.
- Open a task, edit its recommendation, save a version, open its version history to compare snapshots, adopt a preset suggestion and simulate a review handoff.
- Select a calendar date and add a local event; switch position views without losing that event or notification read state.
- Create project, supervision or topic workgroups; invite position assistants, post work arrangements, exchange local messages and revisit each group's history. Assigned positions submit a delivery record before the work owner reviews the linked task. Assistant replies are scripted demonstrations.
- Open the project operations console to select a project, inspect linked milestones and dependencies, review detected changes and risk evidence, record a decision option, complete accountable actions and pass acceptance only after required actions are verified.
- Open Position operations from an assistant alert or the role dashboard. Each of the 17 other positions and company management has a source record, a metric comparison, two response options and a linked SOP. Confirm a plan to create a workgroup assignment. Switch to the delivering position to submit evidence from its inbox, then return to the initiating position to request revision or record acceptance against the scenario criteria. The group retains the assignment, submissions and review history.
- Review demonstration materials in Files; track group assignment, position delivery and owner review as separate steps.
- Ask for company business data (customers, suppliers, projects, quality and more) in the conversation: the assistant first searches a read-only API catalog, then queries live with the signed-in employee's identity and active tenant, trimming the result to a bounded number of rows. When the catalog has no matching capability it says so. Reads only; no edits or exports.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

The manifest declares both `dsh.bundle.patch` and `dsh.client`. The patch inserts the Host carrier; its browser entry registers a keyed `main` panel and a `sidebar.panellist` launcher through Cordis effects, then selects the workbench. A fullscreen, headless DSH Modal presents its interface and owns keyboard focus; nested dialogs close before the workbench on Escape. It uses DSH locale dictionaries, theme tokens, shared controls and a declared store. Unloading the plugin removes its registrations. It does not replace the DSH root, inject HTML into its document or serve a separate application.

| File | Responsibility |
|---|---|
| [Manifest](package.json) | Bundle and browser exports |
| [Patch](dsh/cordis.patch.yml) | Workbench activation row |
| [Browser entry](src/client/index.ts) | Lifecycle-owned registrations |
| [Workbench](src/client/app/Workbench.tsx) | Position and common views |
| [Store](src/client/core/model.ts) | Browser-local workbench state and saved snapshots |
| [Modules](src/client/modules/) | One directory per navigation module (screen, locales, public index) |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Experimental packages](../README.md#status)
- [Client slots](../../client/ui-slots/README.md)
- [Design draft](../../../docs/scratch/shaoshi-workbench/design.md)

<a id="model-experience"></a>
## Model Experience

The conversation searches the current cloud OpenAPI JSON GET catalog with `yuanshu_api_search` and executes authorized reads with `yuanshu_api_query`. Read tools, action discovery, forms and data cards share the login-refreshed five-minute catalog cache; execution never falls back to the generated snapshot. Search supports offsets. Missing permission mappings, unsupported parameters and special transports are reported explicitly. `business_describe_service_operation` describes exact operation parameters and supported fields. Create forms bind declared parent path parameters; edit/delete support parent parameters, text or numeric IDs and PATCH, while retaining supported-field and authorized sibling-list requirements. Writes require human A2UI confirmation. Discovery does not prove authorization or successful integration.

#### KV Cache effect

Workbench navigation and draft edits do not change model requests or their cache. Query arguments vary per call without changing the tool declarations themselves.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Position selection demonstrates presentation adaptation; it grants no identity or business permissions. Company management is an added demonstration view, not a database position. Project management has no configured KPIs; its charts show demonstration progress.
- Chart values, materials and scheduled dates are synthetic. They are not validated KPI formulas or live operational results.
- Handoffs and notifications are local simulations; no external messages are sent and no platform tasks or approvals are created. Workgroup membership, arrangements and message history stay in the browser profile.
- Assistant plans, position delivery records and approval outcomes are scripted demonstrations; no model or MCP tool is called, and delivery does not create or update platform data.
- Position preferences are browser-local prototype context; they are not sent to a model or YuanShu.
- The 16 suggested methods require business approval before use as formal procedures. Self-checks record user assertions; incomplete work can be handed off with visible gaps and is never automatically approved.
- Demo records persist only in this browser profile and are not synchronized across devices or stored as YuanShu business records. YuanShu MCP integration and durable business state are outside this prototype.

<a id="dev-note"></a>
### Dev Note

### Daily and weekly report receipts

Failed report submissions remain available in the workbench todo list with their saved form data, edit action, and retry action. The workbench displays server-confirmed success or the returned failure message.

### Equipment intake and service catalog

The business-record creation skill discovers current backend actions from the refreshed service catalog. The workbench checks the signed-in employee's permissions, builds a review form from the declared request fields, and submits only after confirmation.

The shared workflow and field definitions are documented in the [daily and weekly report skill](skills/yuanshu-work-report/SKILL.md), [daily report field contract](src/plugins/yuanshu-work-records/日报字段契约.md), [weekly report field contract](src/plugins/yuanshu-work-records/周报字段契约.md), [business record creation skill](skills/yuanshu-business-record-create/SKILL.md), and [work record implementation notes](docs/work-records.md).

<details>
<summary>Working context for maintainers — click to expand</summary>

This package is an experimental plugin prototype on `dev`, intended for interface review before platform integration.

</details>

To enable live work, configure the workbench MCP entry with the employee endpoint, OAuth client ID, and YuanShu cloud API base URL (`apiUrl`). The Host verifies the signed-in employee and tenant before reading workbench data. It retains only the verified employee and tenant IDs until the profile expires or the MCP connection generation changes; each workbench projection uses YuanShu authorization. Business-data routes and personal task/calendar REST calls use the cloud API base URL configured by `YUANSHU_REMOTE_API_URL`. For each tenant that uses automatic connection, allow the registered DSH client in YuanShu’s `client_mcp.preauthorized_clients`. When the signed-in user opens Today’s work, DSH obtains a read-only grant for the selected tenant.

Register the exact DSH callback on the YuanShu OAuth client. On a Host advertised as `http://127.0.0.1:3080`, the callback is `http://127.0.0.1:3080/mcp/oauth/callback/56a411dab576919cbca52fcfee03f1a34ff9b37d4858c71c781c9005942ac59f`.

Settings separates local agent management from the **YuanShu platform agents** tab, immediately after platform skill packages. The platform tab lists server agent packages and downloads available uploaded or published versions. Local agents whose codes appear in the platform directory show a synced state; successful uploads refresh that state.

The top-bar Web button requests a single-use console SSO ticket using the current employee and tenant, then opens the returned URL in the system browser on Desktop. Failures show a message without opening the unsigned-in home page; requests are not cached and repeated clicks are blocked while pending and during a short cooldown.

The synced badge indicates a matching platform code and does not block uploading again. Upload and synced indicators remain visible together. Version uploads retain the backend conflict rules for changed content under an existing version.

The workspace control above the assistant composer opens a management dialog with a workspace and session tree. It supports switching, creation and renaming, reuses the Host directory flow, blocks repeated actions while pending and keeps the dialog open on failure.

Workspace management renders the native Harness workspace.browser factory, including search, view options, context menus and row actions. The composer entry shows only the current session’s workspace name, without an icon or dropdown arrow.

The A2UI v1.0 `BusinessChart` catalog supports 12 controlled chart families: line, grouped/stacked bar, stacked area, line/bar combination, donut, heatmap, scatter/bubble, waterfall, funnel, treemap, Gantt, and Sankey. Business modules must build a `ChartSpec` from authorized data and validate it with `parseChartSpec` before rendering `BusinessA2uiChart`. The catalog does not accept arbitrary ECharts options, URLs, scripts, or write actions. Chart families without a verified data source are registered but not populated with sample business data.

The Data sync dialog exposes searchable, paginated detail views for the current MCP tool catalog and live OpenAPI contract. Tool definitions are checked against the signed in employee and tenant; API definitions share the workbench's online Swagger cache. These views are read only. Appearance follows Harness native theme and fonts; legacy appearance values remain readable for configuration compatibility, while the create form permission mode persists under `DSH_HOME/yuanshu-workbench/settings/` with migration from the former temporary file.

### Procurement center

The procurement center is a separate Harness top-level plugin for procurement leaders. Its plugin owns the procurement view and data mapping; reads still pass through the Workbench Host's authorized read-only proxy and YuanShu permissions. Incomplete, inconsistent, or unauthorized data remains unknown. Details are read-only and perform no approvals, orders, or payments. See [`yuanshu-procurement-center`](../yuanshu-procurement-center/README.md) for metric definitions and limits.

The procurement center opens a comprehensive dashboard with six-month tax-inclusive amount and volume, document states, linked requisition progression, supplier/material rankings, completed-order delivery performance, and risk drilldowns. Global charts remain independent of order search. Missing delivery samples or tenant-wide qualification data remain unknown; net and gross amounts are labeled separately, and item taxes must reconcile with order headers.


Business applications include a quality center with inspection and defective quantity trends, conclusions, dispositions, exception categories, severity, linked arrivals, and attention items. It reads complete collections under the employee’s current permissions and supports six-month/year views, hover values, and sortable paginated details. Dedicated inspection tasks, CAPA, and concession lots remain explicitly unsupported until formal queries are available. See [quality center definitions and validation limits](src/client/modules/quality-center/README.md).


Business applications include a [materials center](src/client/modules/material-center/README.md) alongside material management. It shows archive and stock counts, arrival trends, material categories and criticality, warehouse ledger distribution, quantities grouped by unit, stock checks, and safety-stock configuration reminders. Statistics use complete cloud collections under the employee’s permissions; missing fields or definitions remain unknown. Outbound tracking, aging, turnover, and valuation stay pending until their definitions are verified. Compact charts support hover values, group drilldown, and sortable paginated details.

## 最新本地能力目录

Swagger 与已授权 MCP 定义缓存在本地 SQLite，仅保留各来源最新版本；模型先检索摘要，再按需读取参数和返回定义。五分钟新鲜度、登录刷新、条件请求、表结构及权限边界见[能力目录说明](src/capability-catalog/README.md)。此缓存不保存凭据、用户权限或业务数据。

## 个人配置同步

设置中的“个人配置”默认显示完整 JSON。登录后读取本人云端配置，恢复个人页和问答栏偏好（旧主题、字号字段仅保留兼容，不再覆盖原生外观）；修改后自动保存，失败保留本地待同步内容，可重试。技能包和智能体同步使用清单，安装仍经现有包管理流程。字段和同步边界见[个人配置说明](src/client/modules/personal-config/README.md)。

### Hangyu conversation form scope

Hangyu-owned conversations, identified by the native catalog's `retainedBy.yuanshuHangyu` count, do not mount Workbench business-form polling or composer blocks. Releasing that source restores ordinary enterprise form behavior. This presentation scope does not replace server authorization.


### 项目经理详情

项目管理选中项目后默认显示项目概览：目标与范围、负责人、客户、计划和实际日期、进度、预算执行及财务指标；可按需进入任务执行、风险与变更、交付与验收以及既有成本、采购、进度、协作和文档页。

新增专题只读调用 `GET /api/v1/apps/shaoshi/projects/{code}`、`/{code}/finance-summary`、`/{code}/tasks`、`/{code}/risks`、`/{code}/changes`、`/{code}/deliveries`、`/{code}/acceptances`，由宿主透传当前员工和租户身份，不增加写权限。变更、交付、验收按后台分页；任务与风险接口无分页参数，按已加载列表本地分页，排序口径在界面标明。中文枚举取当前 Swagger 字段声明的字典接口，未知标签明确显示原值，不推断状态含义。

验收：有权限时仅加载当前专题，可查看真实记录并分页；财务或字典受限时保留已取得的项目档案；项目主查询受限时显示权限提示；切换项目取消旧请求；缺失财务、日期和负责人不补零、不伪造。上述读取不触发后台写入。

### 对话页面导航

`yuanshu_workbench_navigate` 提供 `list`、`open`、`status` 三个动作。运行中的工作台按当前账号实际可见菜单发布导航目录，包含顶部项目管理、资料中心和个人页入口；已删除的旧菜单不会恢复。模型先从目录选取原始 target，再请求 open；project-operations 支持 project_code 和实际已注册的详情 tab。项目不在首屏时按编码读取正式项目详情后定位。未发布的筛选参数和任意 URL 不接受。

导航不调用业务写接口。主会话及浏览器均沿用企业身份绑定，项目读取仍由后台鉴权；目录过期、目标不可见、项目访问失败或当前有可见表单时拒绝跳转。请求排队不等于完成，只有界面实际切换并回传 completed 后，AI 才可报告已打开；未完成请求会超时失败。现阶段导航桥接运行中的工作台智能问答，不控制外部浏览器。

## Harness 原生设置接入

Harness 左下角账号菜单 → 设置，提供岗位工作台外观、工作模式、业务设置、元枢插件、本机智能体、本机技能、平台技能包、平台智能体、个人页管理和个人配置。正文直接嵌入原生设置，没有嵌套弹窗或第二套分类栏。

插件在 `shell.overlay` 挂载唯一配置容器；岗位工作台与 `settings.section` 订阅同一插件实例的状态。主题与字体统一使用 Harness 原生外观；原工作台外观分类仅提示统一设置入口。员工云端配置恢复、自动保存、失败缓存和重试沿用原同步流程。原工作台设置入口保留用于迁移核对，与原生设置共享配置。

对话首页与侧栏共用后台 OEM 图标，服务不可用时回退到随包元枢标志；工作台业务卡片与弹窗使用原生主题 token 和 Modal，取消独立调色板、字体缩放和装饰性渐变。

## 独立智能问答与数据同步设置

安装并启用 `yuanshu-ai-assistant` 后，非原生对话页面提供 AI 按钮和独立问答浮窗，岗位工作台隐藏原问答栏。授权会话服务、工作区能力和表单仍由工作台基础服务维护，浮窗由独立插件拥有。

Harness 原生设置新增“数据同步”，直接显示 MCP、后台 API、本地能力数据库、飞书与消息连接状态，并复用检测、同步和目录详情动作，无需打开岗位工作台。
