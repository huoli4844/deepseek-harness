---
description: "航宇智造专属待办菜单、对话工具与本机独立数据存储。"
kind: "package-bundle"
---

# 待办事项（航宇智造）

`@deepseek-ai/dsh-yuanshu-hangyu-tasks` 是航宇智造租户专属插件，提供独立的 Harness 一级菜单、航宇待办 API 与 `hangyu_todo_*` 对话工具。它拥有自己的数据文件，不读取或写入少仕待办插件的 `/yuanshu-workbench/todos` 路由及数据。

插件入口为 `src/index.ts`，客户端菜单在 `src/client/index.ts`，存储、路由和工具分别位于 `src/store.ts`、`src/routes.ts`、`src/tools.ts`。客户端经 `/yuanshu-hangyu-tasks/todos` 的 GET、PATCH 和 DELETE 读取、完成、恢复与删除，POST 供新增。数据保存在当前 DSH 主目录下的 `yuanshu-hangyu/todos.json`；少仕待办继续保存在 `yuanshu-workbench/todos.json`。

员工在确认航宇待办后可使用 `hangyu_todo_add`，查看、完成、修改和删除分别由 `hangyu_todo_list`、`hangyu_todo_complete`、`hangyu_todo_update` 与 `hangyu_todo_remove` 管理。主对话与航宇智能问答的当前会话在活动期间绑定登录员工并定时续租，工具按会话绑定的员工读取对应待办清单；未绑定会话不能读取。客户端经本插件的 Harness 授权路由访问数据，不直连数据库。

## 清单视图

页面保留原有两行筛选、统计卡片、清单列宽与展开的最近关注布局，仅通过 Harness 主题 token 适配浅色和深色，不因主题适配调整字号、图标大小或布局尺寸。

航宇员工空清单首次读取时初始化八条带有「模拟」标记的待办，参考「航宇智造运营资料包」的 `data/business-personal-events.json` 和 `data/executive-decisions.json`，保留 2026-12-07 场景日期，不代表当前实际执行状态。已有待办不覆盖；初始化标记持久保存，编辑或删除后不再补回，模拟初始条目不触发过期提醒。

航宇待办的 `priority` 可取 P0、P1、P2、P3、高、中、低，空值表示未设置。新增、编辑和对话工具使用独立字段，旧标题的组合标记读取时拆分，保留业务分类。优先级列可排序，未设置的事项排在末尾。

按完成状态、北京时间和标题备注关键词筛选个人待办。类型按风险、里程碑、会议、文档依次匹配，其他归为任务，不写入存储。统计卡跟随筛选，风险与里程碑仅统计未完成项。「最近关注」显示筛选结果中最近更新的三条。编辑标题、备注和截止时间使用已有 PATCH 接口，保存失败保留输入。未登录或无权读取时显示重试入口，不展示示例记录。

## Model Experience

### HangYu todo operations

#### What the model sees

The model can call `hangyu_todo_list`, `hangyu_todo_add`, `hangyu_todo_complete`, `hangyu_todo_update`, and `hangyu_todo_remove` to manage only the HangYu list. `hangyu_todo_list` returns unfinished items by default and returns completed records when `includeDone` is true. Add, completion, update, and removal descriptions require an explicit employee request or confirmation as applicable; the tools cannot access the Shaoshi list.

#### Token effect

Tool definitions are available while the plugin is mounted. Todo records enter the conversation only after a tool call; the list is not preloaded.

#### KV Cache effect

The tool definitions stay stable during the mounted plugin lifetime. Tool results append to conversation context; changing a definition can change the tool portion of later requests.

## Known Limitations and Deferred Work

- **Cross-device storage** — todos are stored in the local DSH directory and do not synchronize between devices; shared use requires a persistent API with identity checks.
