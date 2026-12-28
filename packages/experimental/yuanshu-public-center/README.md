# 元枢公共中心插件

该插件在同一包内注册三个面向全体员工的公共一级页面：**我的工作**、**组织架构**、**个人中心**。所有页面只读当前员工、租户与后台权限范围内的既有同源代理数据，不新增写接口、白名单或审批动作；航宇租户登录时不注册这些入口。

## 页面结构

入口位于 `src/client/index.ts`，三个主面板与侧栏入口同时注册：

- **我的工作**：主面板 `yuanshu-my-work`，侧栏排序 13，标签「我的工作」。页面分为「概览」「工作台事项」「本机待办」三个页签：概览展示岗位与范围提示、每日简报摘要、近期里程碑和业务工作台快捷入口；工作台事项展示同一工作台投影返回的风险与任务，支持全部/风险/任务筛选、关键词过滤、详情与刷新；本机待办复用基础服务待办卡片，数字人待办提醒打开「我的工作」并定位到本机待办页签。两者共享同一次工作台投影读取，不重复请求。
- **组织架构**：主面板 `yuanshu-organization-center`，侧栏排序 16，标签「组织架构」。顶部右侧以紧凑小卡片展示可见部门、成员总数、当前部门直属与未匹配部门数量；左侧「组织架构」提供输入框，可按部门名称、人员姓名、账号、角色或负责人快速搜索并展示匹配路径；树展示部门、人员叶子以及未匹配到部门的根分组，可逐级展开并选中部门或人员；右侧展示所选部门的负责人与人数口径，或所点选人员的账号、部门、角色、状态、邮箱、手机与账号时间等属性；只读，不提供编辑、启停、角色分配或删除操作。
- **个人中心**：主面板 `yuanshu-profile-center`，侧栏排序 26，标签「个人中心」。页面包含基础资料、当前岗位与兼任岗位、租户信息、权限概览列表（只读）。不伪造租户切换或退出登录，相关操作由 Harness 原生账号菜单负责；未知字段显示占位并标注来源。

页面容器分别在 `src/client/MyWorkPanel.tsx`、`src/client/OrganizationPanel.tsx`、`src/client/ProfilePanel.tsx`，内容组件在 `src/client/components/`。

## 数据范围与只读来源

客户端数据层只调用元枢宿主已有的同源只读代理；鉴权令牌与当前租户只从 `localStorage` 读取 `workbench-client-token` 与 `yuanshu-active-tenant`，不在界面展示请求地址或原始响应。请求期间切换账号或租户时丢弃旧响应，不回显旧身份数据。

| 页面 | 宿主同源请求 | 使用字段 | 页面用途 |
| --- | --- | --- | --- |
| 我的工作 | `GET /yuanshu-workbench/identity/profile` | `active_roles[]`、`data_scope`、`visible_capabilities`、`workbench`、`tenant` | 岗位与范围提示 |
| 我的工作 | `GET /yuanshu-workbench/home?section=dashboard` | `rows[].title/detail` | 每日简报摘要 |
| 我的工作 | `GET /yuanshu-workbench/home?section=assistant` | `items[]` 的 `kind/id/title/code/project/owner/deadline/status` | 风险与任务列表、详情 |
| 我的工作 | `GET /yuanshu-workbench/home?section=calendar` | `rows[].title/detail` | 近期里程碑 |
| 组织架构 | `GET /yuanshu-workbench/organization/departments/tree` | `id/name/parent_id/leader/children` | 部门树与负责人 |
| 组织架构 | `GET /yuanshu-workbench/organization/users?page=&page_size=` | `list[]` 的 `id/username/nickname/department_id/status/roles/effective_roles/email/phone/tenant_username/created_at/updated_at`、`page/page_size/total` | 完整成员目录、组织树人员节点、人员属性与部门人数统计 |
| 个人中心 | `GET /yuanshu-workbench/identity/me` | `id/username/nickname/roles/email/phone/created_at` | 基础资料 |
| 个人中心 | `GET /yuanshu-workbench/identity/profile` | `active_roles`、`department`、`position`、`employee_no`、`supervisor`、`tenant`、`workbench` | 档案资料与租户 |
| 个人中心 | `GET /yuanshu-workbench/identity/positions` | `list[].id/name/description` | 岗位目录与职责描述 |
| 个人中心 | `GET /yuanshu-workbench/user-positions?user_id=` | 任职记录 `position_id/is_primary/status/effective_*` 等 | 当前岗位与兼任岗位 |
| 个人中心 | `POST /yuanshu-workbench/employee-access` | `userId/tenantId/roles/permissions` | 权限概览（只读） |

各来源独立降级：401/403 显示「权限受限」，其余非 2xx、非法响应或网络异常显示「读取失败」，不影响其他区域；缺失字段统一显示 `— — —` 与状态标签及业务来源，不填零、不编造数据。

## 跳转与只读边界

- 「我的工作」快捷入口通过客户端注册注入的 `onOpenWorkbench(panelId)` 调用 `ctx.layout.selectPanel(panelId as MainPanelId)` 跳转到 `yuanshu-procurement-center`、`yuanshu-material-center`、`yuanshu-quality-center`、`yuanshu-finance-center`、`yuanshu-human-center`、`yuanshu-project-management`、`yuanshu-executive-center`；目标工作台未注册或未启用时在页面顶部显示说明。
- 组织架构页面只读：后台用户查询按 `page/page_size` 逐页读取完整成员目录（最多 50 页，超过按读取失败处理）；部门 ID 为空、为 0 或无法匹配部门树的成员统一归入根节点的「未匹配到部门」分组；选中部门展示负责人与直属/包含下级人数口径，选中人员只读展示账号、部门、角色、状态、邮箱、手机与账号时间等属性。
- 本插件不注册任何写接口、白名单或审批动作；所有写操作需前往对应业务工作台或元枢后台，在权限与人工确认流程下办理。

## 验收示例

- 正常：「我的工作」可读到岗位范围、简报指标、风险任务与里程碑；筛选风险/任务并查看详情；点击快捷入口打开目标工作台。「组织架构」可输入关键词快速搜索人员或部门并展开查看部门与人员树、查看未匹配到部门根分组、选中部门查看负责人与人数口径、选中人员查看属性信息。「个人中心」可查看基础资料、当前/兼任岗位、租户和权限编码列表。
- 受限：未登录或令牌失效时各区域显示权限受限说明，不显示零值或伪造记录；单个来源失败时其他来源仍可读；目标工作台未启用时点击跳转显示明确失败说明；切换账号/租户后不显示旧身份数据；航宇租户登录时三个入口均不注册。

## 未接入与待确认

- 「我的工作」跨工作台个人队列聚合待统一接口补齐；当前仅展示岗位投影真实返回的简报、风险、任务与里程碑。
- 组织架构树一次读取完整成员目录，成员超过一万条时按读取失败处理；部门树中的上级部门仅展示名称，不展开部门详情编辑。
- 个人中心不包含租户切换、退出登录、资料编辑、密码修改、通知偏好保存与权限授权操作，避免与 Harness 原生账号菜单或元枢后台写链路重复。

## 分层与测试

- 领域类型：`src/client/model.ts`、`src/client/my-work-model.ts`、`src/client/organization-model.ts`、`src/client/profile-model.ts`
- 数据层：`src/client/source-shared.ts`、`src/client/*-source.ts`、`src/client/*-parse.ts`
- 视图模型：`src/client/viewmodel-utils.ts`、`src/client/*-viewmodel.ts`
- 展示层：`src/client/components/`
- 容器：`src/client/*Panel.tsx`

测试位于 `tests/`，覆盖数据源解析与独立降级、身份切换不回显旧数据、纯函数视图模型、组织树与人员属性渲染及注册回调，不访问真实网络。
