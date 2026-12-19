---
description: "Harness 应用的元枢登录与共享固定配置。"
kind: "package-group"
---

# yuanshu/ — 元枢登录与固定配置

[English](README.md) | 中文

## 概要

通过此分组将 Harness Web 登录接入元枢，并在宿主插件与桌面壳之间共享元枢固定配置。登录服务提供构建后的登录页并处理认证后返回 Web 应用的流程；配置库读取并校验 `config/yuanshu.json`。

## 目录

- [包](#packages)
- [相关文档](#related-documentation)
- [开发备注](#dev-note)

-----

<a id="packages"></a>
## 包

这些包接入 Harness HTTP 服务器、宿主插件与桌面壳。

| 包 | 职责 |
|---|---|
| [`yuanshu-login-server`](yuanshu-login-server/README.zh.md) | 提供登录页并处理浏览器登录交接 |
| [`yuanshu-config`](yuanshu-config/README.zh.md) | 读取并校验固定的 `config/yuanshu.json`，提供后台地址、软件更新与插件配置 |

<a id="related-documentation"></a>
## 相关文档

- [HTTP 服务器子系统](../../docs/subsystems/web-server.zh.md) — 路由注册和请求准入。

<a id="dev-note"></a>
## 开发备注

无。
