---
description: "从 DSH 侧边栏面板浏览元枢技能、智能体与插件，并查看本机安装情况。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-yuanshu-skills

[English](README.md) | 中文

## 概述

员工可浏览元枢技能、智能体和插件，查看本机安装状态并上传本机条目。后台技能与智能体卡片支持编辑和删除，插件卡片展示发布状态、租户启用状态、关联租户和平台共享信息。管理员按权限配置插件、版本和角色授权。上传的版本须经发布后才能上架。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## 使用此包

在 DSH profile 上添加带 `apiUrl` 的 `yuanshu-skills` 条目，登录元枢，然后在侧边栏打开**元枢市场**。右上角搜索框在卡片页签本地过滤，并把关键词传给**插件市场**后台查询；插件市场内部不再重复显示搜索框。技能市场页签读取 `GET /api/v1/skills`；**从来源安装**向 `/api/v1/skills/install-from-source` 发起 POST，**导入技能包**把所选文件 POST 到 `/api/v1/skills/import-package`，**下载**以流方式访问 `/api/v1/skills/{id}/export-package`。智能体市场页签经工作台代理 `GET /yuanshu-workbench/agent-store` 读取后台目录，下载走 `GET /yuanshu-workbench/agent-store/{code}/{version}/download`；本机安装比对读取同代理的 `local` 端点。后台技能与智能体卡片提供**编辑**与**删除**：技能经 `/yuanshu-skills/skills/{id}`（`GET` 详情、`PUT` 更新、`DELETE ?force=true` 删除）并读取 `/yuanshu-skills/dicts/skill_category` 分类选项，智能体编辑提交 `POST /yuanshu-skills/agents`，删除提交 `DELETE /yuanshu-skills/agents/{code}`。**已安装技能**页签合并 `GET /yuanshu-workbench/skill-store/bundled` 内置清单与 `local` 端点；**已安装智能体**页签合并宿主智能体预设注册表与 `local` 端点；**已安装插件**页签读取宿主插件管理器清单。**上传**技能走 `POST /yuanshu-workbench/skill-store/local/upload`，上传智能体走 `POST /yuanshu-workbench/agent-store/local/{code}`，上传本机插件通过上传弹窗填写或确认插件字段，调用 `POST /yuanshu-skills/workbench-plugins/local-package` 由宿主打包本机插件，再用现有 `/api/v1/workbench-plugins` 接口登记插件并上传首个版本，弹窗显示提交成功或失败原因。**插件市场**页签直接展示按权限控制的后台插件管理列表：后台插件列表与写请求通过 `/yuanshu-skills/workbench-plugins` 同源代理，调用 `GET` 与 `POST /api/v1/workbench-plugins`、`PUT` 与 `DELETE /api/v1/workbench-plugins/{id}`，以及 multipart `POST /api/v1/workbench-plugins/{id}/versions`。新插件分平台全局或指定租户，表单包括插件标识、名称、分类、说明、图标和必启设置。版本上传表单包括严格 SemVer 版本号、工作台兼容范围、发布备注与 ZIP 文件。新插件先以未发布状态登记，上传的版本也先保持未上架；版本列表根据分页详情接口读取。平台管理员可发布插件与版本、设置推荐版本、编辑或删除记录，租户管理员可更新本租户插件配置。租户与角色选择器通过 `GET /api/v1/tenants`（回退 `GET /api/v1/user/tenants`）加载所属租户，通过 `GET /api/v1/roles/all?status=1` 加载启用角色；创建插件时通过 `PUT /api/v1/workbench-plugins/{id}/roles` 提交 `tenant_id`、`access_mode`（`all`、`roles` 或 `none`）与 `role_ids` 保存角色授权；插件创建与编辑请求提交 `scope` 与 `platform_shared`，其中平台共享仅平台全局插件可编辑。当本机条目与元枢后台条目（插件、技能或智能体）均提供版本且版本不一致时，卡片会显示版本不一致提醒：已安装页签提供上传新版本，市场页签提供下载后台版本；元数据中未提供版本的本机技能或智能体不显示提醒。插件市场通过本机插件清单与后台插件详情比对版本；插件下载走 `GET /yuanshu-skills/workbench-plugins/{id}/versions/{versionID}/download`，失败时回退到 `/yuanshu-skills/me/workbench-plugins/{id}/versions/{versionID}/download`。上传与后台已有插件对应的本机插件时，会向该插件上传新版本，而不是重复登记插件。

<a id="understand-the-implementation"></a>
## 理解实现

- `src/skills-proxy.ts` 把技能、技能与智能体后台管理、字典、租户列表与插件管理同源路由映射到元枢路径，并拒绝其他方法。
- `src/index.ts` 在宿主 Web 服务器上注册前缀路由，转发 `Authorization` 与 `X-Active-Tenant`，原样透传二进制下载，通过 `local-plugin-package.ts` 为已安装插件生成上传用 ZIP，并提供 `/yuanshu-skills/builtin-plugins` 返回安装包内置插件包名。
- `src/client/skills-store.ts` 负责市场数据归一化与卡片组装；后台插件管理由 `plugin-source.ts`、`plugin-response.ts`、`plugin-viewmodel.ts` 与 `plugin-operation.ts` 分层负责，后台技能与智能体管理由 `catalog-admin-source.ts`、`catalog-admin-viewmodel.ts`、`CatalogAdminDialog.tsx` 与 `CatalogAdminDialogView.tsx` 分层负责。
- `src/client/SkillsMarket.tsx` 渲染六个页签，并在插件市场页签直接承载 `PluginManagementContainer.tsx`、在本机插件上传时打开 `LocalPluginUploadDialog.tsx`、在后台技能与智能体卡片上打开 `CatalogAdminDialog.tsx`；`PluginManagement.tsx` 展示管理列表与弹窗，`PluginForm.tsx` 展示插件、租户和版本字段；`TenantSelect.tsx` 与 `use-tenant-options.ts` 通过 `/yuanshu-skills/tenants`（回退 `/yuanshu-skills/user-tenants`）加载所属租户下拉选项，`RoleAccessFields.tsx` 与 `use-role-options.ts` 通过 `/yuanshu-skills/roles/all` 加载访问模式与角色选项。
- `src/client/index.ts` 经槽位 `inject` 把宿主插件管理器清单读取器注入已安装插件页签，隐藏 `/yuanshu-skills/builtin-plugins` 返回的安装包内置插件（`presetPlugins` 清单与安装包依赖），并合并 `/yuanshu-tenant/state` 中后台下发的租户插件。

<a id="model-experience"></a>
## 模型体验

无：本包在浏览器中呈现宿主数据，不向模型请求添加任何内容。

#### KV 缓存影响

无。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 技能支持编辑基本信息与删除，但不提供发布和执行；智能体卡片支持下载、编辑和删除，安装仍在设置页完成。智能体删除依赖后台提供 `DELETE /api/v1/apps/deepseek-harness/agents/{code}` 接口。
- 后台插件管理需元枢账号拥有相应接口权限。页面上传上限依照后端附件约定限制为 50 MiB，后端仍会执行 ZIP 内容校验。Swagger 对管理列表每行和详情版本字段定义不完整，页面依据附件接口协议解析和校验这些返回字段。
- 列表字段按防御式方式读取，因为元枢 OpenAPI 对这些路由的 schema 是泛化的；详情对话框展示原始记录。

### 开发备注

无。
