---
description: "元枢个人中心独立插件：只读展示个人基础资料、岗位任职、租户与权限概览。"
kind: "package-bundle"
---

# 个人中心（yuanshu-profile-center）

[English](README.md) | 中文

## 概述

元枢个人中心插件在 Harness 侧栏注册独立的「个人中心」页面，通过既有同源只读代理读取当前员工的身份、工作台档案、岗位目录、任职记录与员工权限，只读展示基础资料、当前与兼任岗位、租户与权限编码概览。

## 目录

- [使用说明](#use-this-package)
- [HTTP 方法与路径（宿主代理）](#http-methods-and-paths-host-proxy)
- [独立插件运行](#independent-plugin-operation)
- [Model Experience](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

## 使用说明

<a id="use-this-package"></a>

员工在当前账号权限范围内查看个人资料、岗位任职、租户与权限概览。页面注册主面板 `yuanshu-profile-center`，侧栏排序 26，标签「个人中心」。租户切换与退出登录由 Harness 原生账号菜单负责，页面不提供资料编辑、密码修改或权限授权操作。

## HTTP 方法与路径（宿主代理）

<a id="http-methods-and-paths-host-proxy"></a>

浏览器只调用元枢宿主已有的同源只读代理，鉴权令牌与租户只从 `localStorage` 的 `workbench-client-token` 与 `yuanshu-active-tenant` 读取。

| 请求 | 使用字段 | 用途 |
| --- | --- | --- |
| `GET /yuanshu-workbench/identity/me` | `id`、`username`、`nickname`、`roles`、`email`、`phone`、`created_at` | 基础资料 |
| `GET /yuanshu-workbench/identity/profile` | `active_roles`、`department`、`position`、`employee_no`、`supervisor`、`tenant`、`workbench` | 档案资料与租户 |
| `GET /yuanshu-workbench/identity/positions` | `list[].id`、`name`、`description` | 岗位目录与职责描述 |
| `GET /yuanshu-workbench/user-positions?user_id=` | 任职记录 `position_id`、`is_primary`、`status`、生效区间及相关字段 | 当前岗位与兼任岗位 |
| `POST /yuanshu-workbench/employee-access` | `userId`、`tenantId`、`roles`、`permissions` | 权限概览（只读） |

各来源独立降级：401/403 显示权限受限，其余异常显示读取失败；缺失字段保持占位并标注业务来源，不填零、不编造数据；切换账号或租户时丢弃旧响应。

## 独立插件运行

<a id="independent-plugin-operation"></a>

本包声明独立的 `dsh/cordis.patch.yml` 与 `@deepseek-ai/dsh-yuanshu-platform-core/client` 外部依赖，既可作为预置插件随安装包分发，也可在元枢市场「已安装插件」中打包并提交至元枢后台插件市场作为独立插件发布。

## Model Experience

无；本插件仅在浏览器中展示宿主身份与权限数据，不增加模型请求内容。

#### KV 缓存影响

无。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 页面不包含租户切换、退出登录、资料编辑、密码修改、通知偏好保存与权限授权操作；相关操作仍在 Harness 原生账号菜单或元枢后台办理。
- 任职记录按当前北京时间业务日期与当前员工过滤；岗位目录缺失时保留占位与来源标签。

### 开发备注

共享只读字段、请求工具与样式由 `@deepseek-ai/dsh-yuanshu-platform-core/client` 提供；本包保留独立补丁与构建入口，可单独上传插件市场。
