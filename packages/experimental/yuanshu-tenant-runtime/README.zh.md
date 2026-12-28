---
description: "元枢租户运行时：登录后挂载当前租户的插件目录，登出或切换租户时释放。"
kind: package-bundle
---
# @deepseek-ai/dsh-yuanshu-tenant-runtime

[English](README.md) | 中文

## 概述

元枢宿主插件。登录后校验员工与租户，从 `/api/v1/me/workbench-plugins` 获取当前角色生效的插件，下载缺失版本到本地缓存并通过运行中的 Loader 挂载；登出或切换租户时释放。后台不可用时沿用上次成功同步的缓存清单，没有缓存时回退到本地 `tenants/<租户标识>/` 开发目录。基础插件与通用技能、智能体保持加载，本包只负责租户专属插件。`presetPlugins` 中的安装包内置插件在后台清单出现时会跳过，不下载也不重复挂载。

## 目录

- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

<a id="model-experience"></a>
## Model Experience

### 租户插件

#### What the model sees

本插件不注册工具、提示词或消息，只挂载 `tenants/<租户标识>/cordis.patch.yml` 声明的租户插件条目；这些插件各自定义模型可见的接口。

#### Token effect

本包不增加任何 token。被挂载的租户插件加载后按其自身逻辑增加工具或提示词。

#### KV Cache effect

无；本包不组装或发送模型请求。

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- 生效插件由后台租户与角色配置决定；`config/yuanshu.json` 的 `runtime.tenantsDir` 仅在没有缓存清单时作为开发兜底（见 [tenants/README.zh.md](../../../tenants/README.zh.md)）。已加载插件版本、包路径与 SHA-256 会按员工保存在本地 SQLite 数据库 `$DSH_HOME/yuanshu-workbench/plugins/plugins.sqlite`；下次登录复用相同版本记录，仅下载新增或版本不同的插件包。下载的插件包会按后台 SHA-256 与大小校验后缓存到 `$DSH_HOME/yuanshu-workbench/plugins`（按插件与版本分目录）；下载失败时优先沿用上次缓存版本，没有缓存则跳过该插件。
- 本地开发目录只插入条目或覆盖已有条目的 `disabled` 与 `config`；`cordis.patch.yml` 中的 `!!js` 表达式会被拒绝。后台返回清单时，如果本地开发条目的包名与后台插件一致且包版本更高，则挂载本地条目，不下载后台旧版本。
- 切换租户会先释放旧租户再挂载新租户；挂载失败时工作台回到基础插件并报告失败的路径。

### 开发备注

无。
