---
description: "少仕员工在 Harness 中查看和处理当前账号的待办事项，并从数字人提醒进入待办面板。"
kind: "package-bundle"
---

# 元枢待办事项

## Summary

少仕员工可在 Harness 一级面板查看当前账号的待办事项及处理状态，也可从数字人提醒直接打开待办面板。待办读取和处理复用元枢基础服务；本包不提供航宇智造的待办工具、路由或存储。CLI Web 配置和元枢桌面默认组合包含此包。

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

CLI Web 配置和元枢桌面默认组合会加载此包；插件将「待办事项」注册为 Harness 一级面板。面板显示当前账号有权访问的少仕待办数据。

### 功能范围

插件入口位于 `src/client/index.ts`，页面容器位于 `src/client/panel.tsx`。客户端经元枢基础服务读取待办快照；`yuanshu_todo_*` 工具和 `yuanshu-workbench/todos.json` 由基础服务维护。

航宇智造待办由独立的 `@deepseek-ai/dsh-yuanshu-hangyu-tasks` 包提供。此包不读取或修改航宇待办。

-----

<a id="实现说明"></a>
## 实现说明

<details>
<summary>维护者实现说明</summary>

`dsh/cordis.patch.yml` 将此包作为 Cordis 插件插入组合。插件注册一级面板，并将数字人待办提醒的打开动作指向该面板。待办数据访问仍由元枢基础服务负责。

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

- 面板可见性不替代后台鉴权；实际待办范围由当前员工身份和服务端授权决定。

<a id="dev-note"></a>
### Dev Note

<details>
<summary>维护者工作上下文</summary>

None.

</details>
