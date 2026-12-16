---
description: "从 DSH 侧边栏面板浏览元枢技能、智能体与插件，并查看本机安装情况。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-yuanshu-skills

[English](README.md) | 中文

## 概述

本面板以卡片形式展示元枢发布的技能、智能体与本机插件，并标注每张卡片在本机的安装状态：技能按名称比对 `$DSH_HOME/skills` 的已安装目录与随包内置技能，智能体按编码比对 `$DSH_HOME/agents` 的本机包，插件直接来自宿主插件管理器清单并展示启用状态。**本机技能**与**本机智能体**两个页签分别展示已安装条目（合并随包内置/宿主预设与本机目录并按名称去重），卡片右上角提供上传动作，把本机技能目录或智能体包发布到元枢后台供其他员工下载。技能页签保留从来源地址安装、导入技能包文件与下载导出技能包。宿主用员工的 bearer 令牌和当前租户把元枢请求转发给元枢 REST API；浏览器只调用同源路由。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## 使用此包

桌面 profile 使用 `YUANSHU_REMOTE_API_URL` 作为元枢 API 地址，与平台基础服务保持一致。后台地址不同时，请设置此环境变量。其他 DSH profile 需添加带 `apiUrl` 的 `yuanshu-skills` 条目。登录元枢后，在侧边栏打开**元枢市场**。技能页签读取 `GET /api/v1/skills`；**从来源安装**向 `/api/v1/skills/install-from-source` 发起 POST，**导入技能包**把所选文件 POST 到 `/api/v1/skills/import-package`，**下载**以流方式访问 `/api/v1/skills/{id}/export-package`。智能体页签经工作台代理 `GET /yuanshu-workbench/agent-store` 读取后台目录，下载走 `GET /yuanshu-workbench/agent-store/{code}/{version}/download`；本机安装比对读取同代理的 `local` 端点。**本机技能**页签合并 `GET /yuanshu-workbench/skill-store/bundled` 内置清单与 `local` 端点；**本机智能体**页签合并宿主智能体预设注册表与 `local` 端点。**上传**技能走 `POST /yuanshu-workbench/skill-store/local/upload`，上传智能体走 `POST /yuanshu-workbench/agent-store/local/{code}`。插件页签读取宿主插件管理器清单，缺少该服务时展示空列表。每个页签显示当前条目数量，页面右上角的搜索框按名称、描述与标签过滤卡片。

<a id="understand-the-implementation"></a>
## 理解实现

- `src/skills-proxy.ts` 把八个同源路由映射到元枢路径，并拒绝其他方法。
- `src/index.ts` 在宿主 Web 服务器上注册前缀路由，转发 `Authorization` 与 `X-Active-Tenant`，并原样透传二进制下载。
- `src/client/skills-store.ts` 是唯一的请求层，负责把 `data.list`、`data.items` 和普通数组归一化，并按页签组装带安装标注的市场卡片。
- `src/client/SkillsMarket.tsx` 渲染分类页签、卡片网格、安装与导入对话框、原始详情对话框和下载动作。
- `src/client/index.ts` 经槽位 `inject` 把宿主插件管理器清单读取器注入插件页签。

## 模型体验

无：本包在浏览器中呈现宿主数据，不向模型请求添加任何内容。

#### KV 缓存影响

无。

## 已知限制与后续工作

- 首版不发布、编辑或执行技能，只支持浏览、安装、导入与导出；智能体卡片提供下载，安装仍在设置页完成。
- 元枢后台暂无插件市场目录接口，插件页签只展示本机已安装插件。
- 列表字段按防御式方式读取，因为元枢 OpenAPI 对这些路由的 schema 是泛化的；详情对话框展示原始记录。
