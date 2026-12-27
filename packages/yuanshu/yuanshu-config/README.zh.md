---
description: "元枢固定配置读取库：校验统一的 config/yuanshu.json，提供后台地址、软件更新、插件市场和预制插件配置。"
kind: package-library
---
# @deepseek-ai/dsh-yuanshu-config

[English](README.md) | 中文

## 概述

共享宿主侧配置读取库，负责读取并校验固定的 `config/yuanshu.json`。元枢宿主插件通过它获取后台地址和运行时参数；桌面壳通过它获取软件更新地址与默认插件市场索引。打包后的桌面端在 `resources/config/yuanshu.json` 携带同一份配置，部署后不在运行期修改。

## 目录

- [配置字段](#configuration-fields)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## 配置字段

<a id="configuration-fields"></a>

| 字段 | 说明 |
|---|---|
| `endpoints.platformApi` | 元枢身份与通用接口基地址。 |
| `endpoints.mcpUrl` | 元枢 MCP 接入地址。 |
| `endpoints.dataApi` | 业务数据接口基地址。 |
| `endpoints.doclibApi`、`endpoints.skillsApi`、`endpoints.feedbackApi`、`endpoints.loginApi`、`endpoints.tenantApi` | 资料库、技能市场、问题反馈、登录服务和租户校验接口基地址。 |
| `runtime.mcpClientId`、`runtime.mcpStartupTimeoutMs`、`runtime.mcpRequestTimeoutMs` | MCP 客户端标识和超时。 |
| `runtime.tenantsDir` | 租户插件目录；相对路径基于配置根目录解析，留空表示不挂载租户插件。 |
| `appUpdate.url` | 软件更新根地址；留空表示禁用在线更新，`appUpdate.urls` 可按平台覆盖。Gitee（`https://gitee.com/<owner>/<repo>`）、GitCode（`https://gitcode.com/<owner>/<repo>`）或 GitHub（`https://github.com/<owner>/<repo>`）公开仓库地址会读取其发行版列表，以发行版说明作为版本说明，选择高于当前版本且带匹配平台安装包（macOS 为 `.zip`、Windows 为 `.exe`、Linux 为 `.AppImage`）的最高 SemVer 版本后再下载安装。拆分为分卷的安装包（如 `app.zip.001`/`.002` 或 `app.zip.part1`/`.part2`）在编号从 1 连续时合成一个逻辑安装包，按顺序下载并拼接后再安装；编号不连续或缺失分卷的组会被忽略。其他地址按当前平台目标（`mac-arm64`、`mac-x64`、`win-x64`、`linux-x64`）追加目录，若已包含目标目录则直接使用。 |
| `appUpdate.urls.mac`、`appUpdate.urls.win`、`appUpdate.urls.linux` | 可选的按平台更新源覆盖，分别对应 macOS、Windows 和 Linux；非空值在该平台替代 `appUpdate.url`，留空或省略时回退到 `appUpdate.url`。 |
| `appUpdate.channel`、`appUpdate.autoCheck`、`appUpdate.checkIntervalMinutes`、`appUpdate.autoDownload`、`appUpdate.requireUserConfirmation` | 默认更新渠道、自动检查开关与周期、后台自动下载与用户确认策略。 |
| `pluginMarket.defaultIndexes` | 插件市场默认索引地址；用户仍可在市场设置中添加其他来源。 |
| `pluginUpdates` | 预制插件更新模式（`manual`、`notify`、`auto`）、检查周期、生效时机和构建脚本审批要求。 |
| `presetPlugins` | 离线内置的预制插件清单，列出标识、包名和默认启用状态。 |

业务分支接入软件在线更新时，在 `appUpdate.url` 填写该分支的更新根地址或 Gitee、GitCode 或 GitHub 公开仓库地址，macOS 与 Windows 使用不同公开仓库时可分别配置 `appUpdate.urls.mac` 与 `appUpdate.urls.win`；更新能力、分卷拼接、版本说明展示和版本新旧判断由基础分支的桌面壳提供。

<a id="model-experience"></a>
## Model Experience

无，固定配置校验不注册工具、提示词或会话事件。

#### KV Cache effect

无。

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- 配置从固定位置读取；仅在测试或本地诊断时通过 `YUANSHU_CONFIG_FILE` 指定其他路径。
- JSON 非法、缺少必填地址或更新配置格式错误时，启动立即失败并指出配置文件和字段。
- 预制插件更新由独立更新插件按已配置的插件市场索引执行；纯离线部署继续使用安装包副本。

### 开发备注

无。
