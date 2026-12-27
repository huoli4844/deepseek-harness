---
description: "在当前员工和租户身份下向元枢提交问题描述、截图、视频或日志文件。"
kind: "package-bundle"
---

# 元枢问题反馈插件

[English](README.md) | 中文

## 概述

企业员工可在 Harness 各内容页和对话页使用“问题反馈”悬浮按钮，填写问题描述、上传或粘贴截图、视频或日志文件。设置页的“日志信息”也可将选中日志文件作为附件上传至问题反馈。按钮与弹窗均可拖动，弹窗记录打开时所在页面。插件拥有界面、中文文案与上传／提交路由，不依赖 `yuanshu-workbench`；停用岗位工作台不影响反馈功能。插件随桌面安装版默认分发并启用。

## 目录

- [服务与授权](#service-and-authorization)
- [验收](#verification)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

## 服务与授权

<a id="service-and-authorization"></a>

宿主配置 `apiUrl` 默认使用元枢云服务；注册同源 `POST /yuanshu-feedback` 和 `POST /yuanshu-feedback/upload`，转发到 `POST /api/v1/ai/feedback` 和 `POST /api/v1/ai/feedback/upload`。后台 `issue_type` 保留正式枚举 `dsh_workbench`，不是插件依赖标记。

沿用元枢登录提供的员工凭据和当前租户，Harness 会话和后台分别校验身份。插件不直连数据库、不扩大数据权限。截图、视频或日志文件最多十份，每份不超过 50 MB。先上传附件，再提交反馈；收到成功回执才清空输入，失败保留描述和附件以便修正重试。关闭插件会移除全局按钮、弹窗和宿主路由。

## 验收

<a id="verification"></a>

关闭元枢工作台，仍可从项目管理、人力中心或对话页打开反馈、粘贴截图和提交。上传失败、会话失效或后台拒绝时显示错误并保留内容。停用反馈插件后，全局入口和路由均消失。

<a id="model-experience"></a>
## 模型体验

### 问题反馈

#### 模型看到的内容

`shell.overlay` 反馈入口不注册模型工具、提示词或模型消息。

#### token 用量影响

反馈与附件直接提交后台，不占用模型 token。

#### KV Cache 影响

提交反馈不改变会话前缀。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 需要完成元枢账号登录；单独使用原生模型账号不具备企业反馈权限。反馈历史和处理进度目前在后台管理，插件只负责提交问题。关闭反馈弹窗会结束本次编辑；提交期间请等待回执。附件成功上传但反馈失败时，重试可能产生新的附件上传记录。

### 开发备注

无。
