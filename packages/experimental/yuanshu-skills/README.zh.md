---
description: "从 DSH 侧边栏面板浏览并安装元枢技能。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-yuanshu-skills

[English](README.md) | 中文

## 概述

本面板列出元枢发布的技能、技能来源与技能包，支持已登录员工从来源地址安装技能、导入技能包文件并下载导出的技能包。宿主用员工的 bearer 令牌和当前租户把每个请求转发给元枢 REST API；浏览器只调用同源 `/yuanshu-skills/*` 路由。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## 使用此包

在 DSH profile 上添加带 `apiUrl` 的 `yuanshu-skills` 条目，登录元枢，然后在侧边栏打开**技能市场**。三个页签分别读取 `GET /api/v1/skills`、`GET /api/v1/skill-sources` 和 `GET /api/v1/skill-packages`。**从来源安装**向 `/api/v1/skills/install-from-source` 发起 POST，**导入技能包**把所选文件 POST 到 `/api/v1/skills/import-package`，**下载**以流方式访问 `/api/v1/skills/{id}/export-package`。

<a id="understand-the-implementation"></a>
## 理解实现

- `src/skills-proxy.ts` 把八个同源路由映射到元枢路径，并拒绝其他方法。
- `src/index.ts` 在宿主 Web 服务器上注册前缀路由，转发 `Authorization` 与 `X-Active-Tenant`，并原样透传二进制下载。
- `src/client/skills-store.ts` 是唯一的请求层，负责把 `data.list`、`data.items` 和普通数组归一化。
- `src/client/SkillsMarket.tsx` 渲染页签、安装与导入对话框、原始详情对话框和下载动作。

## 模型体验

无：本包在浏览器中呈现宿主数据，不向模型请求添加任何内容。

#### KV 缓存影响

无。

## 已知限制与后续工作

- 首版不发布、编辑或执行技能，只支持浏览、安装、导入与导出。
- 列表字段按防御式方式读取，因为元枢 OpenAPI 对这些路由的 schema 是泛化的；详情对话框展示原始记录。
