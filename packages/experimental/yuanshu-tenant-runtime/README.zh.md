---
description: "元枢租户运行时：登录后挂载当前租户的插件目录，登出或切换租户时释放。"
kind: package-library
---
# @deepseek-ai/dsh-yuanshu-tenant-runtime

[English](README.md) | 中文

## Summary

元枢宿主插件。登录后读取安装包内 `tenants/<租户标识>/`，校验 `tenant.json` 与 `cordis.patch.yml`，并通过运行中的 Loader 挂载该租户的插件条目；登出或切换租户时释放。基础插件与通用技能、智能体保持加载，本包只负责租户专属插件。

## Model Experience

### 租户插件

#### What the model sees

本插件不注册工具、提示词或消息，只挂载 `tenants/<租户标识>/cordis.patch.yml` 声明的租户插件条目；这些插件各自定义模型可见的接口。

#### Token effect

本包不增加任何 token。被挂载的租户插件加载后按其自身逻辑增加工具或提示词。

#### KV Cache effect

无；本包不组装或发送模型请求。

## Known Limitations and Deferred Work

- 租户目录不由后台下发，由开发人员在仓库或安装包内手动维护；目录由 `config/yuanshu.json` 的 `runtime.tenantsDir` 指定（相对路径基于配置文件根目录解析，见 [tenants/README.zh.md](../../../tenants/README.zh.md)），目录缺失时宿主日志会给出缺少的路径。
- 插件代码随安装包分发，运行期不从后台下载。
- 租户目录只插入条目或覆盖已有条目的 `disabled` 与 `config`；`cordis.patch.yml` 中的 `!!js` 表达式会被拒绝。
- 切换租户会先释放旧租户再挂载新租户；挂载失败时工作台回到基础插件并报告失败的路径。
