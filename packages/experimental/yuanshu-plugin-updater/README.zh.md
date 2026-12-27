---
description: "元枢预制插件更新插件：检查固定配置中的插件市场来源并更新可覆盖的预制插件。"
kind: package-reference
---
# @deepseek-ai/dsh-yuanshu-plugin-updater

[English](README.md) | 中文

## 概述

宿主插件，读取 `config/yuanshu.json` 中的 `presetPlugins`、`pluginUpdates` 和 `pluginMarket.defaultIndexes`。按启用的预制插件清单在已配置的插件市场索引中查找更新的兼容版本，并通过 `pluginManager` 安装到 profile；安装包内置副本继续作为离线种子，profile 副本通过 `dsh.bundle.overridable` 覆盖它。`manual` 模式不自动检查，`notify` 只记录可用版本，`auto` 自动应用更新；构建脚本审批遵循 `requireBuildScriptApproval`。

## 目录

- [更新状态](#update-status)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## 更新状态

<a id="update-status"></a>

`YuanshuPluginUpdaterState` 记录更新模式 `mode`、检查是否进行中 `checking`、可用更新 `available`、已应用更新 `applied` 和失败项 `errors`。`lastCheckedAt` 可省略，存在时表示上次检查时间。

<a id="model-experience"></a>
## Model Experience

无，预制插件更新检查不注册模型可见工具或会话事件。

#### KV Cache effect

无。

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- 更新需要挂载插件市场服务，且至少一个已配置索引可读并列出预制插件包。
- 运行中进程能否立即加载新版本取决于 HMR 的解析重算；不能立即应用时会报告 `restart-required`，重启后生效。

### 开发备注

无。
