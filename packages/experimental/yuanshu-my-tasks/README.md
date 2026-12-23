---
description: "少仕员工在 Harness 一级面板查看岗位工作台投影的风险与任务，并切换到本机待办，同时保留数字人待办提醒入口。"
kind: "package-bundle"
---

# 元枢任务与待办（已合并）

> 本插件的工作台事项与本机待办已合并进 `@deepseek-ai/dsh-yuanshu-public-center` 的「我的工作」页面；默认桌面与 CLI 组合不再加载本包，仅保留包以兼容历史引用。

## Summary

少仕员工可在 Harness 一级面板「任务与待办」查看当前岗位工作台投影返回的风险与任务，也可切换到既有本机待办清单，并从数字人提醒直接打开该面板。工作台事项只读同源宿主投影，本机待办复用元枢基础服务；本包不提供航宇智造的待办工具、路由或存储。CLI Web 配置和元枢桌面默认组合包含此包。

## Table of Contents

- [使用方式](#使用方式)
- [实现说明](#实现说明)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="使用方式"></a>
## 使用方式

CLI Web 配置和元枢桌面默认组合会加载此包；插件将「任务与待办」注册为 Harness 一级面板，数字人待办提醒的打开动作指向该面板。面板顶部提供「工作台事项」与「本机待办」两个视图。

### 功能范围

- 「工作台事项」为默认视图，读取宿主同源 `GET /yuanshu-workbench/home?section=assistant`，展示投影 `items[]` 中的风险与任务，支持按风险/任务类别筛选、关键词本地过滤、状态标签、详情字段与来源说明「岗位工作台投影 A」。
- 加载中、未登录、无权限与读取失败均显示对应说明；投影未返回事项时显示真实空态，不补造事项或数值。
- 「本机待办」复用元枢基础服务的 `TodosCard`，保留既有待办完成、删除与刷新交互。
- 面板明确提示：工作台事项来自当前岗位工作台投影；跨所有业务工作台的个人待办统一聚合需后台统一接口，当前不伪造。

### 数据与权限

数据层位于 `src/client/source.ts`，只读取同源 `/yuanshu-workbench/home?section=assistant`，从 `localStorage` 读取 `workbench-client-token` 与 `yuanshu-active-tenant` 并附带 `authorization` 与 `X-Active-Tenant` 请求头。缺少凭证时返回未登录状态；宿主返回 401 归为未登录、403/424 归为无权限、其余非 2xx 或非法响应归为读取失败。请求支持取消信号，响应返回前登录令牌或租户发生变化时丢弃迟到结果。本包不提供任何工作台写接口。

航宇智造待办由独立的 `@deepseek-ai/dsh-yuanshu-hangyu-tasks` 包提供。此包不读取或修改航宇待办。

-----

<a id="实现说明"></a>
## 实现说明

<details>
<summary>维护者实现说明</summary>

`dsh/cordis.patch.yml` 将此包作为 Cordis 插件插入组合。插件入口位于 `src/client/index.ts`，注册一级面板并将数字人提醒的读取与打开动作接线到基础服务与当前面板。客户端按层拆分为 `model.ts`（类型）、`parse-home.ts`（响应校验）、`source.ts`（同源读取与身份校验）、`viewmodel.ts`（筛选、选中、占位与空态）、`components/WorkbenchItemsView.tsx`（纯展示）与 `panel.tsx`（状态编排与双视图切换）；样式位于 `panel.module.css`。`yuanshu_todo_*` 工具和 `yuanshu-workbench/todos.json` 仍由基础服务维护。

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [元枢插件包总览](../插件包总览.md)
- [元枢基础服务](../yuanshu-platform-core/README.zh.md)

-----

<a id="model-experience"></a>
## Model Experience

None, as the client task panel renders Host-backed data and handles user navigation without contributing model input.

#### KV Cache effect

None; this panel does not change provider requests or their reusable prefixes.

## Known Limitations and Deferred Work

- 跨所有业务工作台的个人待办统一聚合需要后台统一接口；当前「工作台事项」只展示岗位工作台投影实际返回的风险与任务，不聚合或伪造其他工作台待办。
- 统一任务中心只汇总展示工作台事项，不直接写入；处置、判定与关闭需回到来源工作台完成。
- 面板可见性不替代后台鉴权；实际事项范围由当前员工身份和服务端授权决定。

<a id="dev-note"></a>
### Dev Note

<details>
<summary>维护者工作上下文</summary>

None.

</details>
