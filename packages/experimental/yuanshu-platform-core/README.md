---
description: "元枢企业基础服务：身份权限、原生设置、业务代理、A2UI 与智能问答会话。"
kind: "package-bundle"
---

# 元枢基础服务

`@deepseek-ai/dsh-yuanshu-platform-core` 为独立业务插件提供身份权限、服务目录、A2UI 确认表单、原生设置、智能问答会话和技能加载。岗位工作台页面、侧栏入口与旧插件注册已经删除；本包不提供主内容页。

## 配置与兼容

桌面发行配置使用 `YUANSHU_REMOTE_API_URL` 与 `YUANSHU_REMOTE_MCP_URL` 指定元枢服务。后台请求沿用当前员工身份和租户，由后台判定操作权限；插件不直连业务数据库。MCP 授权仍通过既有员工账号和 OAuth 客户端完成。

保留 `/yuanshu-workbench/*` 同源路由、MCP 服务标识、文案命名空间和本地存储键，避免已有登录、授权、个人设置及待提交记录失效。这些兼容标识不再对应岗位工作台页面。桌面启动时自动将旧 profile 中的包名、菜单补丁迁至本基础服务，并保留云端连接配置。

## 使用入口

- 项目、业务中心、工作记录、工程日历和待办通过各自独立插件打开。
- 智能问答由[独立插件](../yuanshu-ai-assistant/README.md)提供；问题反馈由[反馈插件](../yuanshu-feedback/README.md)提供。
- 个人配置、业务设置和数据同步显示在 Harness 原生设置中。
- 登录后普通租户进入原生对话；航宇租户保留航宇页面。基础服务不选择或替换主页面。

## 行为边界

登录后异步刷新后台目录、MCP 能力与账号权限。业务接口元数据和字段定义由云端发布，技能描述操作流程。写入先通过 A2UI 展示并等待用户确认，收到正式成功回执后才结束；失败保留表单和用户输入。接口不可用或权限不足时显示实际状态，不伪造数据。

客户端公共能力见 [plugin-support.ts](src/client/plugin-support.ts)，宿主路由和后台能力见 [src/index.ts](src/index.ts)，随包技能见 [skills](skills/AGENTS.md)。停用基础服务会影响仍使用这些公共能力的业务插件。

## New conversation home

Only the Hangyu Zhizao tenant displays static scenario prompts on the standalone blank conversation home through the host's `conversation.hero.suggestions` slot. Selecting a prompt fills the draft; the user reviews and sends it. The source contract in `src/client/app/conversation-suggestions/` can later be backed by authorized todo or notification summaries without changing the host shell. Until an API is connected, the home shows prompts only and makes no claims about live business data. Other tenants do not register this slot.

## 财务支出看板

财务中心设独立“本月支出”标签，分列已付清申请归集金额与已批准待付余额，支持月度、自然半年度和全年；不显示月度项目成本及付款行动清单。工资仅作为应发核算参考单列，不与付款重复相加；社保公积金和差旅分类的缺失口径见[公司支出看板口径与接口缺项](docs/公司支出看板口径与接口缺项.md)。完整逐笔现金流需后台提供分次付款和业务来源关联。

## Model Experience

### Enterprise tools and skills

#### What the model sees

当前授权会话仅发现与员工任务匹配的已注册工具和流程技能。业务目录通过 `yuanshu_api_search`、`yuanshu_api_describe` 和 `yuanshu_api_query` 分步提供检索、接口详情与查询执行，不会因为基础包加载而把整个 Swagger 或数据库快照放入上下文。具体工具定义与技能由包内宿主和技能清单维护。

#### Token effect

工具声明与命中的流程技能按当前会话配置和任务条件进入上下文；删除岗位页面本身不增加工具或提示词。

#### KV Cache effect

本包迁移不主动重建现有会话。工具配置或技能内容变化可能改变后续请求前缀；模型服务决定是否及如何复用缓存。

## Known Limitations and Deferred Work

- 部分独立插件仍复用本包公开的业务组件、身份和设置能力，不应单独卸载基础服务。历史同源路由和 MCP 标识为兼容旧客户端暂予保留，尚未统一更名。未连接服务或未取得员工授权的数据继续显示不可用状态。
