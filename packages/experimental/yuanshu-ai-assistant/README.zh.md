---
description: "使用已登录员工的助手会话打开和调整文字问答浮窗。"
kind: "package-bundle"
---

# 元枢智能问答插件

[English](README.md) | 中文

## 概述

员工从数字人的「文字问答」打开浮窗。拖动标题栏可移动浮窗，拖动四边或四角可缩放。位置与尺寸保存在本机，收起后保留对话。

## 目录

- [授权和使用](#access-and-behavior)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

## 授权和使用

<a id="access-and-behavior"></a>

浮窗通过 `shell.overlay` 注册，仅在数字人或业务插件调用 `service.request()` 时打开，没有独立按钮。输入框、工作区选择和 A2UI 确认沿用原生能力。`yuanshu-platform-core` 的 `yuanshuAssistant` 服务提供已授权的会话和业务访问。浮窗不新增后台接口、不连接数据库、不保存凭据。

- 切换面板时浮窗保持打开。首次连接失败时可在浮窗内重试，无需离开当前页面。
- 停用插件时移除浮窗并释放监听，助手服务继续维护会话。

<a id="model-experience"></a>
## 模型体验

### 文字问答

#### 模型看到的内容

用户提交的消息进入原会话，沿用已授权的工具。`ctx.yuanshuAssistant` 浮窗不增加提示词或工具。

#### token 用量影响

移动或打开浮窗不增加 token 用量。

#### KV Cache 影响

浮窗状态不改变请求前缀。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 建立新会话需要启用元枢基础服务并取得员工授权。

### 开发备注

无。
