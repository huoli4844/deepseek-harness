---
description: "元枢企业基础服务：身份权限、原生设置、业务代理、A2UI 与智能问答会话。"
kind: "package-bundle"
---

# 元枢基础服务

English | [中文](README.zh.md)

## Summary

`@deepseek-ai/dsh-yuanshu-platform-core` 为独立业务插件提供身份权限、服务目录、A2UI 确认表单、原生设置、智能问答会话和技能加载。本包提供独立的员工即时聊天面板，岗位工作台由业务插件提供。

## Table of Contents

- [配置与兼容](#configuration)
- [使用入口](#usage)
- [Instant messaging](#instant-messaging)
- [行为边界](#behavior)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## 配置与兼容

<a id="configuration"></a>

元枢服务地址由固定配置 `config/yuanshu.json` 的 `endpoints.platformApi`、`endpoints.mcpUrl` 和 `endpoints.dataApi` 统一提供；插件配置仍可显式覆盖。后台请求沿用当前员工身份和租户，由后台判定操作权限；插件不直连业务数据库。MCP 授权仍通过既有员工账号和 OAuth 客户端完成。

保留 `/yuanshu-workbench/*` 同源路由、MCP 服务标识、文案命名空间和本地存储键，避免已有登录、授权、个人设置及待提交记录失效。这些兼容标识不再对应岗位工作台页面。桌面启动时自动将旧 profile 中的包名、菜单补丁迁至本基础服务，并保留云端连接配置。

`ctx.yuanshuTodoIdentity` resolves the task owner from a verified request or active session and checks the tenant. Sessions retain `plugin:yuanshu-workbench/account-owner`, `plugin:yuanshu-workbench/flow-target` and `plugin:yuanshu-workbench/flow-success` for ownership, the selected flow and its receipt. Daily reports exclude `yuanshu-flow-guide` and `yuanshu-delete-review` messages from employee input.

## 使用入口

<a id="usage"></a>

- 基础分支默认提供资料库、技能与通用交互插件。项目管理、工作记录、工程日历以及采购、物资、质量、财务、人力中心由对应业务分支维护。
- 智能问答由[独立插件](../yuanshu-ai-assistant/src/index.ts)提供；问题反馈由[反馈插件](../yuanshu-feedback/src/index.ts)提供；预制插件更新检查由[插件更新器](../yuanshu-plugin-updater/README.md)提供。
- 工作模式、个人配置、数据同步和日志信息显示在 Harness 原生设置中。技能、智能体与插件的浏览、安装和上传由[元枢市场](../yuanshu-skills/README.md)提供，设置页不再重复这些列表。
- `ctx.yuanshuMyWorkContributions` registers titled, positioned, ordered and optionally visibility-gated contributions for the "My Work" page; plugins can provide an `items` source so the host renders the overview card and aggregates all plugin items into the summary tab, or provide a custom `component` that receives the host `refresh` and `openPanel(panelId)` capabilities. Duplicate `id` registrations and definitions without either surface fail immediately, and contribution errors are isolated by the host. Shared `PluginWorkItems` renders plugin items with loading, denied, failure and empty states and routes item clicks to the open callback.
- 登录后进入原生对话。基础服务不选择或替换租户页面。

When the server reports an expired, revoked or invalid access token, the workbench refreshes it and retries the drive, collection or document listing once for the same account and tenant. Cancelled reads, writes and permission denials do not trigger this retry.

## Instant messaging

<a id="instant-messaging"></a>

After signing in, select a tenant with chat enabled and open Instant messaging in the sidebar. Only while the panel is open, it sends your employee credentials, active tenant, client type `dsh` and a random installation ID through the same-origin proxy to the configured YuanShu platform. WebSocket and fallback long polling use the same installation ID. The panel checks for missed updates on reconnect and every 30 seconds while visible. Each membership has a sync cursor and a history version. A sequence gap is accepted only when the server confirms its size in `skipped_seq_count`. A reset replaces the window and removes stale quotes and recalled attachments.

The conversation list supports keyword search, pinned-first ordering, unread badges and mute tags; right-clicking a conversation opens a menu to mark it read, pin or unpin it, and toggle muting. The left column toggles between the "Chats" and "Contacts" tabs, and a draggable splitter between the list column and the main pane adjusts its width (220–480px, pointer drag or left/right arrow keys): contacts are grouped by department and searchable, selecting a person shows a profile card from which a direct chat can be started and the panel returns to the chats tab. Sending a message, uploading an attachment and advancing the read cursor share the text, the file (multipart) and the read position respectively. Messages offer a right-click menu: copy the text, quote-reply (a quote bar appears above the composer and the bubble renders the server-provided quoted content), save attachments as files, and recall (available for your own messages within five minutes of sending); attachment downloads fetch the file stream through the same-origin proxy: on Desktop, downloads land silently in the chat folder configured in "Chat settings" (empty falls back to the system downloads folder) and the local IndexedDB registry records the saved path per message (the database stores path references only, never file bytes), and saved file cards show a "saved" tag; on Web the browser download flow is used without path registration. IndexedDB stores up to 500 recent messages per membership. The panel validates the snapshot with the server before showing messages or marking them read. Switching accounts clears message snapshots. The message flow inserts centred time dividers following WeChat rules: shown for the first message, across days, or when the gap from the previous message reaches five minutes; the current day prints HH:mm only, yesterday prints "昨天 HH:mm", and older messages carry the date; clicking a divider toggles between the full year-month-day time and the short form. Text, image, voice and file bubbles all carry WeChat-style tails pointing to the sender's avatar (tail colour matches the bubble, positioned near the top). The composer foot carries a WeChat-style toolbar: an emoji picker that inserts text emoji, file sending, screen capture (one frame converted to a PNG attachment) and voice input (recorded audio is sent as an attachment and requires microphone access). File messages render as WeChat-style file cards (file name and size on the left, an extension-coloured folded-corner type badge on the right, the whole card downloads on click); image messages render a thumbnail inside the bubble; clicking opens a lightbox preview that supports zooming and rotation via toolbar, mouse wheel, double-click and keyboard (+/-/0/R), drag-to-pan once zoomed, and 1:1 original pixel size; it closes on backdrop click or Esc and offers a right-click menu (copy image, save as, close) plus download; voice messages render WeChat-style voice bubbles (duration and animated waveform, click to play or stop); direct chats hide the sender name above bubbles while group chats keep it; pasting or dropping files stages them above the composer for preview (images show thumbnails, removable individually) and they are sent together with the text once the send button is clicked. Typing @ in the composer opens a member picker; picking someone inserts @name into the draft and carries the mentions along with the message. The "start chat" dialog multi-selects from the chat directory: one person opens a direct chat, several people create a group (with a name). Group avatars render an aggregate grid of member avatars (up to nine tiles; members without avatars fall back to initial tiles), lazily loaded and cached per conversation. The conversation header carries a "Chat files" tab: browse every file shared in the conversation by category (images, documents, audio, video, archives), with filename search, cursor paging for older files, image thumbnails with lightbox preview and download; the server excludes recalled files from the results. The members drawer toggles pinning and muting; the group owner can rename the group and edit its notice, invite directory members, click a member to open an action menu (set as admin, transfer ownership, remove from group), and dissolve the group after a two-step confirmation; non-owners can leave the group after a two-step confirmation. When tenant chat is disabled, a guide page shows and admins can enable it.

Closing the panel stops updates and releases the in-memory history and cursors. The platform retains the messages and read positions. The workbench stores the installation ID in local storage under `yuanshu-im-installation`. Removing that key generates a new ID on the next visit. The panel keeps messages out of assistant history and exposes no model tools.

## 行为边界

<a id="behavior"></a>

登录后异步刷新后台目录、MCP 能力、账号权限和本年度节假日。对话记录写入本地 SQLite 单库 `$DSH_HOME/sessions/.segments/sessions.sqlite`（未设置时为 `~/.dsh/sessions/.segments/sessions.sqlite`），绑定员工账号后在 `sessions.tenant_id` 与 `sessions.user_id` 记录会话所属租户和员工；派生会话继承父会话归属，未绑定会话保留 NULL。节假日优先读取宿主用户目录 `$DSH_HOME/yuanshu-workbench/holidays.sqlite`（未设置时为 `~/.dsh/yuanshu-workbench/holidays.sqlite`）；本地没有年度记录时才请求 Timor 公开接口，并将成功结果写入本地 SQLite。业务接口元数据和字段定义由云端发布，技能描述操作流程。写入先通过 A2UI 展示并等待用户确认，收到正式成功回执后才结束；失败保留表单和用户输入。接口不可用或权限不足时显示实际状态，不伪造数据。宿主日志默认每天写入 `$DSH_HOME/logs/host-YYYY-MM-DD.jsonl`（未设置时为 `~/.yuanshu/logs/host-YYYY-MM-DD.jsonl`），默认保留最近 30 天；所有插件（宿主与浏览器侧）通过 `ctx.logger` 输出的日志以及页面未处理异常都会进入对应日期的文件，插件配置的 `logging` 可覆盖目录、文件名、保留天数与级别，设为 `false` 关闭。检测到其他窗口或标签页切换账号、退出登录、切换租户，或当前页面凭证被替换时，工作台整页重新加载并按新账号重新读取权限；静默刷新令牌不触发重载。切换账号后旧账号已绑定会话的宿主工具授权租约立即失效；打开旧会话时按当前账号重新绑定归属并读取最新权限。会话租约长期有效，令牌刷新只更新租约凭据，退出登录主动撤销；失效后由会话绑定协调器单飞重绑。元枢 MCP 连接发现旧 OAuth 授权与当前登录账号不一致时撤销旧授权并按新账号重新授权。访问令牌仅在后台明确返回 `AUTH_` 类失效错误时轮换并通知租户运行时重新同步，宿主业务路由的普通 401 不触发令牌轮换。设置页的“日志信息”通过同源 `/yuanshu-workbench/logs/files` 与 `/yuanshu-workbench/logs/file` 查看当日及历史每日日志，只允许读取本插件命名的日志文件（单个不超过 20 MB），并可将选中日志作为附件上传至问题反馈；反馈上传复用 `/yuanshu-feedback/upload` 与 `/yuanshu-feedback`，成功后显示回执，失败保留日志内容和描述。

客户端公共能力见 [plugin-support.ts](src/client/plugin-support.ts)，宿主路由和后台能力见 [src/index.ts](src/index.ts)，随包技能见 [skills](skills/AGENTS.md)。停用基础服务会影响仍使用这些公共能力的业务插件。

<a id="model-experience"></a>
## Model Experience

### Enterprise tools and skills

#### What the model sees

当前授权会话仅发现与员工任务匹配的已注册工具和流程技能。业务目录通过 `yuanshu_api_search`、`yuanshu_api_describe` 和 `yuanshu_api_query` 分步提供检索、接口详情与查询执行，不会因为基础包加载而把整个 Swagger 或数据库快照放入上下文。具体工具定义与技能由包内宿主和技能清单维护。

#### Token effect

工具声明与命中的流程技能按当前会话配置和任务条件进入上下文；删除岗位页面本身不增加工具或提示词。

#### KV Cache effect

本包迁移不主动重建现有会话。工具配置或技能内容变化可能改变后续请求前缀；模型服务决定是否及如何复用缓存。

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- 部分独立插件仍复用本包公开的业务组件、身份和设置能力，不应单独卸载基础服务。历史同源路由和 MCP 标识为兼容旧客户端暂予保留，尚未统一更名。未连接服务或未取得员工授权的数据继续显示不可用状态。

### Dev Note

None.
