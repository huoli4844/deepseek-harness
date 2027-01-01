---
description: "元枢企业基础服务：身份权限、原生设置、业务代理、A2UI 与智能问答会话。"
kind: "package-bundle"
---

# 元枢基础服务

[English](README.md) | 中文

## 概述

`@deepseek-ai/dsh-yuanshu-platform-core` 为独立业务插件提供身份权限、服务目录、A2UI 确认表单、原生设置、智能问答会话和技能加载。本包提供独立的员工即时聊天面板，岗位工作台由业务插件提供。

## 目录

- [配置与兼容](#configuration)
- [使用入口](#usage)
- [即时聊天](#instant-messaging)
- [行为边界](#behavior)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## 配置与兼容

<a id="configuration"></a>

元枢服务地址由固定配置 `config/yuanshu.json` 的 `endpoints.platformApi`、`endpoints.mcpUrl` 和 `endpoints.dataApi` 统一提供；插件配置仍可显式覆盖。后台请求沿用当前员工身份和租户，由后台判定操作权限；插件不直连业务数据库。MCP 授权仍通过既有员工账号和 OAuth 客户端完成。

保留 `/yuanshu-workbench/*` 同源路由、MCP 服务标识、文案命名空间和本地存储键，避免已有登录、授权、个人设置及待提交记录失效。这些兼容标识不再对应岗位工作台页面。桌面启动时自动将旧 profile 中的包名、菜单补丁迁至本基础服务，并保留云端连接配置。

`ctx.yuanshuTodoIdentity` 从已验证的请求或有效会话中取得待办归属，并核对租户。会话继续使用 `plugin:yuanshu-workbench/account-owner`、`plugin:yuanshu-workbench/flow-target` 和 `plugin:yuanshu-workbench/flow-success` 保存员工归属、流程目标和成功回执。`yuanshu-flow-guide` 与 `yuanshu-delete-review` 消息均不计入日报中的员工输入。

## 使用入口

<a id="usage"></a>

- 基础分支默认提供资料库、技能与通用交互插件。项目管理、工作记录、工程日历以及采购、物资、质量、财务、人力中心由对应业务分支维护。
- 智能问答由[独立插件](../yuanshu-ai-assistant/src/index.ts)提供；问题反馈由[反馈插件](../yuanshu-feedback/src/index.ts)提供；预制插件更新检查由[插件更新器](../yuanshu-plugin-updater/README.zh.md)提供。
- 工作模式、个人配置、数据同步和日志信息显示在 Harness 原生设置中。技能、智能体与插件的浏览、安装和上传由[元枢市场](../yuanshu-skills/README.zh.md)提供，设置页不再重复这些列表。
- 登录后进入原生对话。基础服务不选择或替换租户页面。

## 即时聊天

<a id="instant-messaging"></a>

员工登录并选定已启用聊天的租户后，可从侧栏打开“即时聊天”。面板打开时才会通过同源代理向配置的元枢平台发送员工登录凭据、当前租户、终端类型 `dsh` 和随机生成的安装标识。面板通过长轮询接收更新，按成员关系和消息序号同步历史与撤回状态。

会话列表支持关键词搜索、置顶会话优先排序、未读徽标与免打扰标记，右键会话可弹出操作菜单：标为已读、置顶或取消置顶、切换免打扰。左栏可在「会话」与「通讯录」页签间切换，列表栏与右侧内容之间有可拖动分隔条（220–480px，支持指针拖动与左右方向键微调）：通讯录按部门分组展示全体员工并支持检索，点选员工在右侧查看资料卡，可一键发起私聊并跳回会话页签。发送文字、上传附件和标为已读时，平台分别接收消息内容、文件（multipart）和已读位置；消息支持右键操作菜单：复制文本、引用回复（输入框上方显示引用条，气泡内渲染服务端返回的引用内容）、附件另存为与撤回（撤回只允许撤回自己的消息），附件下载经同源代理取回文件流。消息流按微信规则插入居中时间条：首条消息、跨自然日或与上一条间隔 5 分钟以上时显示，当天只显示时分，昨天显示「昨天 HH:mm」，更早则带日期；点击时间条可在完整年月日时分与简写之间切换。文本、图片、语音与文件气泡均带微信式朝向发送者头像的小尾巴（颜色与气泡一致、位置靠上）。输入区底部为微信式工具条：表情面板插入文本表情、发送文件、屏幕截图（抓取一帧转 PNG 按附件发送）与语音输入（录制结束后按附件发送，需麦克风权限）。文件消息渲染为微信式文件卡片（文件名与大小居左、按扩展名着色的折角类型徽章居右，整卡点击即下载）；图片类消息在气泡内显示缩略图，点击打开灯箱预览：支持工具栏、滚轮、双击与键盘（+/-/0/R）放大缩小与旋转，放大后可拖拽平移，也可按 1:1 查看原始像素；点击遮罩或按 Esc 关闭，右键提供复制图片、另存为与关闭，也可下载；语音消息渲染为微信式语音气泡（显示时长与声波动画，点击即可播放/停止）；私聊气泡不显示发送者人名，群聊保留；粘贴或拖拽文件到输入框先进入待发送预览区（图片带缩略图，可单独移除），点击发送后与文字一并发出；在输入框键入 @ 会弹出成员选人浮层，选择后以 @昵称 插入草稿并随消息携带 mentions 提及。「发起聊天」弹窗从聊天通讯录多选：选一人直接打开私聊，选多人创建群聊（需填写群名）。群聊头像以成员头像九宫格聚合展示（最多 9 块，无头像成员回退首字瓷砖），成员列表懒加载并按会话缓存。会话头部提供「聊天文件」页签：按分类（图片/文档/音频/视频/压缩包等）浏览会话内全部文件，支持文件名搜索、游标翻页加载更早文件、图片缩略图与灯箱预览及下载，撤回文件灰显不可下载。成员抽屉可置顶、切换免打扰；群主在抽屉内可修改群名称与群公告、邀请通讯录成员入群、点击成员弹出操作菜单（设为群管理员、转让群主、移出群聊），并可在两步确认后解散群聊；非群主可经两步确认退出群聊。租户未启用聊天时展示引导页，管理员可一键启用。

关闭面板会停止轮询并释放内存中的聊天记录和游标，平台保存的消息与已读状态会保留。安装标识保存在工作台本地存储的 `yuanshu-im-installation` 键中，清除该键后下次打开会重新生成。聊天面板不会把消息写入助手历史或注册为模型工具。

## 行为边界

<a id="behavior"></a>

登录后异步刷新后台目录、MCP 能力、账号权限和本年度节假日。对话记录写入本地 SQLite 单库 `$DSH_HOME/sessions/.segments/sessions.sqlite`（未设置时为 `~/.dsh/sessions/.segments/sessions.sqlite`），绑定员工账号后在 `sessions.tenant_id` 与 `sessions.user_id` 记录会话所属租户和员工；派生会话继承父会话归属，未绑定会话保留 NULL。节假日优先读取宿主用户目录 `$DSH_HOME/yuanshu-workbench/holidays.sqlite`（未设置时为 `~/.dsh/yuanshu-workbench/holidays.sqlite`）；本地没有年度记录时才请求 Timor 公开接口，并将成功结果写入本地 SQLite。业务接口元数据和字段定义由云端发布，技能描述操作流程。写入先通过 A2UI 展示并等待用户确认，收到正式成功回执后才结束；失败保留表单和用户输入。接口不可用或权限不足时显示实际状态，不伪造数据。宿主日志默认每天写入 `$DSH_HOME/logs/host-YYYY-MM-DD.jsonl`（未设置时为 `~/.yuanshu/logs/host-YYYY-MM-DD.jsonl`），默认保留最近 30 天；所有插件（宿主与浏览器侧）通过 `ctx.logger` 输出的日志以及页面未处理异常都会进入对应日期的文件，插件配置的 `logging` 可覆盖目录、文件名、保留天数与级别，设为 `false` 关闭。访问令牌仅在后台明确返回 `AUTH_` 类失效错误时轮换并通知租户运行时重新同步，宿主业务路由的普通 401 不触发令牌轮换。设置页的“日志信息”通过同源 `/yuanshu-workbench/logs/files` 与 `/yuanshu-workbench/logs/file` 查看当日及历史每日日志，只允许读取本插件命名的日志文件（单个不超过 20 MB），并可将选中日志作为附件上传至问题反馈；反馈上传复用 `/yuanshu-feedback/upload` 与 `/yuanshu-feedback`，成功后显示回执，失败保留日志内容和描述。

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

元枢组合默认停用 Harness 原生 `ui-brand-official` 品牌插件，空白对话首页不再显示像素鲸鱼背景。平台名称与 Logo 继续由基础服务的 OEM 品牌入口提供。

### 开发备注

无。
