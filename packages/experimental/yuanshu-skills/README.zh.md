---
description: "从 DSH 侧边栏面板浏览元枢技能、智能体与插件，并查看本机安装情况。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-yuanshu-skills

[English](README.md) | 中文

## 概述

本面板以卡片形式展示元枢发布的技能、智能体与本机插件，并标注每张卡片在本机的安装状态：技能按名称比对 `$DSH_HOME/skills` 的已安装目录与随包内置技能，智能体按编码比对 `$DSH_HOME/agents` 的本机包，插件直接来自宿主插件管理器清单并展示启用状态。**已安装技能**与**已安装智能体**两个页签分别展示已安装条目（合并随包内置/宿主预设与本机目录并按名称去重），卡片右上角提供上传动作，把本机技能目录或智能体包发布到元枢后台供其他员工下载。技能页签保留从来源地址安装、导入技能包文件与下载导出技能包。宿主用员工的 bearer 令牌和当前租户把元枢请求转发给元枢 REST API；浏览器只调用同源路由。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## 使用此包

在 DSH profile 上添加带 `apiUrl` 的 `yuanshu-skills` 条目，登录元枢，然后在侧边栏打开**元枢市场**。技能页签读取 `GET /api/v1/skills`；**从来源安装**向 `/api/v1/skills/install-from-source` 发起 POST，**导入技能包**把所选文件 POST 到 `/api/v1/skills/import-package`，**下载**以流方式访问 `/api/v1/skills/{id}/export-package`。智能体页签经工作台代理 `GET /yuanshu-workbench/agent-store` 读取后台目录，下载走 `GET /yuanshu-workbench/agent-store/{code}/{version}/download`；本机安装比对读取同代理的 `local` 端点。**已安装技能**页签合并 `GET /yuanshu-workbench/skill-store/bundled` 内置清单与 `local` 端点；**已安装智能体**页签合并宿主智能体预设注册表与 `local` 端点。**上传**技能走 `POST /yuanshu-workbench/skill-store/local/upload`，上传智能体走 `POST /yuanshu-workbench/agent-store/local/{code}`。插件页签保留本机插件清单，点击**管理后台插件**后可查看、登记、编辑、删除后台插件和版本，上传 ZIP 版本，并按权限管理发布、推荐状态和租户启用配置。新插件分平台全局或指定租户，表单包括插件标识、名称、分类、说明、图标和必启设置。版本上传表单包括严格 SemVer 版本号、工作台兼容范围、发布备注与 ZIP 文件。新插件先以未发布状态登记，上传的版本也先保持未上架。版本列表根据分页详情接口读取。后台写请求通过 `/yuanshu-skills/workbench-plugins` 同源代理，宿主转发员工令牌和当前租户。

<a id="understand-the-implementation"></a>
## 理解实现

- `src/skills-proxy.ts` 把技能与后台插件管理同源路由映射到元枢路径，并拒绝其他方法。
- `src/index.ts` 在宿主 Web 服务器上注册前缀路由，转发 `Authorization` 与 `X-Active-Tenant`，并原样透传二进制下载。
- `src/client/skills-store.ts` 负责技能、智能体及本机插件清单；后台插件管理由 `plugin-source.ts`、`plugin-response.ts`、`plugin-viewmodel.ts` 与 `plugin-operation.ts` 分层负责。
- `src/client/SkillsMarket.tsx` 渲染分类页签与市场卡片；`PluginManagementContainer.tsx` 编排分页查询和受确认的写入，`PluginManagement.tsx` 展示管理列表与弹窗，`PluginForm.tsx` 展示插件、租户和版本字段。
- `src/client/index.ts` 经槽位 `inject` 把宿主插件管理器清单读取器注入插件页签。

## 模型体验

无：本包在浏览器中呈现宿主数据，不向模型请求添加任何内容。

#### KV 缓存影响

无。

## 已知限制与后续工作

- 首版不发布、编辑或执行技能，只支持浏览、安装、导入与导出；智能体卡片提供下载，安装仍在设置页完成。
- 后台插件管理需元枢账号拥有相应接口权限。页面上传上限依照后端附件约定限制为 50 MiB，后端仍会执行 ZIP 内容校验。Swagger 对管理列表每行和详情版本字段定义不完整，页面依据附件接口协议解析和校验这些返回字段。
- 列表字段按防御式方式读取，因为元枢 OpenAPI 对这些路由的 schema 是泛化的；详情对话框展示原始记录。
