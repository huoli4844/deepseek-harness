---
description: "元枢组织架构独立插件：只读展示部门与人员树、未匹配到部门成员分组、人员属性与快速搜索。"
kind: "package-bundle"
---

# 组织架构（yuanshu-organization-center）

[English](README.md) | 中文

## 概述

元枢组织架构插件在 Harness 侧栏注册独立的「组织架构」页面，通过既有同源只读代理读取当前员工可见的部门树与完整成员目录，展示可搜索到每位人员的树形结构，将未匹配到部门的成员归入根节点，并在右侧展示所选部门或人员属性。插件只读，不发送任何成员写请求。

## 目录

- [使用说明](#use-this-package)
- [HTTP 方法与路径（宿主代理）](#http-methods-and-paths-host-proxy)
- [独立插件运行](#independent-plugin-operation)
- [Model Experience](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

## 使用说明

<a id="use-this-package"></a>

员工与管理者在当前账号与租户权限范围内浏览组织架构树。页面注册主面板 `yuanshu-organization-center`，侧栏排序 16，标签「组织架构」。

- 左侧卡片提供快速搜索输入框，可按部门名称、人员姓名、账号、角色与部门负责人搜索；树形结构支持逐级展开，并包含「未匹配到部门」根分组。
- 顶部右侧使用紧凑小卡片展示可见部门、成员总数、当前部门直属成员与未匹配部门成员数量。
- 选中人员时展示成员编号、账号、租户账号、所属部门、角色、状态、邮箱、手机与账号时间；选中部门时展示负责人、直属成员数与包含下级成员数。

## HTTP 方法与路径（宿主代理）

<a id="http-methods-and-paths-host-proxy"></a>

浏览器只调用元枢宿主已有的同源只读代理，鉴权令牌与租户只从 `localStorage` 的 `workbench-client-token` 与 `yuanshu-active-tenant` 读取。

| 请求 | 使用字段 | 用途 |
| --- | --- | --- |
| `GET /yuanshu-workbench/organization/departments/tree` | `id`、`name`、`parent_id`、`leader`、`children` | 部门树与负责人 |
| `GET /yuanshu-workbench/organization/users?page=&page_size=` | `id`、`username`、`nickname`、`department_id`、`status`、`roles`、`effective_roles`、`email`、`phone`、`tenant_username`、`created_at`、`updated_at` | 完整成员目录、人员节点、属性与人数统计 |

各来源独立降级：401/403 显示权限受限，其余异常显示读取失败；缺失字段保持占位并标注业务来源，不填零、不编造数据；切换账号或租户时丢弃旧响应。

## 独立插件运行

<a id="independent-plugin-operation"></a>

本包声明独立的 `dsh/cordis.patch.yml` 与 `@deepseek-ai/dsh-yuanshu-platform-core/client` 外部依赖，既可作为预置插件随安装包分发，也可在元枢市场「已安装插件」中打包并提交至元枢后台插件市场作为独立插件发布。

## Model Experience

无；本插件仅在浏览器中展示宿主组织数据，不增加模型请求内容。

#### KV 缓存影响

无。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 完整成员目录按每页 200 条读取，最多 50 页；超出上限时按读取失败处理，不展示部分结果。
- 本插件仅只读展示组织数据；编辑、启停、角色分配与删除仍在元枢后台办理。

### 开发备注

共享只读字段、请求工具与样式由 `@deepseek-ai/dsh-yuanshu-platform-core/client` 提供；本包保留独立补丁与构建入口，可单独上传插件市场。
