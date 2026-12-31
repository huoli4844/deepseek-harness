---
description: "选用内置形象或本机 VRM 文件，设置桌面数字人浮层与小窗。"
kind: "package-bundle"
---

# 元枢 3D 数字人形象插件

[English](README.md) | 中文

## 概述

元枢工作台的外壳数字人浮层与设置分区实现。本分支固定关闭数字人：设置页的启用开关禁用，浮层、唤醒和语音提醒均不激活，数字人小窗入口与快捷键设置也不可用。

插件通过 `shell.overlay` 注册浮层，不新增侧栏菜单或导航入口。渲染纯客户端完成，不访问后台 API，不直连数据库，不保存凭据，不扩大当前员工权限。

## 目录

- [授权和数据范围](#access-and-storage)
- [验收](#verification)
- [交互方式](#controls)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

## 授权和数据范围

<a id="access-and-storage"></a>

导入的模型保存在本机浏览器的 `yuanshu-avatar-3d` IndexedDB 数据库中，不上传。选择示例模型时，从 `cdn.jsdelivr.net` 下载 pixiv three-vrm 示例。

## 验收

<a id="verification"></a>

- 数字人在本分支固定关闭。设置页「设置 → 数字人」的「启用数字人」复选框保持禁用并显示停用说明，历史保存的启用状态也不再生效。
- 桌面端窗口模式仅提供完整工作台和极简对话，不显示数字人小窗入口与快捷键设置，切换请求会被拒绝。
- 停用插件时浮层随插件卸载，不残留窗口监听或动画循环。

## 交互方式

<a id="controls"></a>

数字人停用期间以下交互不会激活。单击形象启动或结束[数字人语音对话](../yuanshu-avatar-voice/README.zh.md)。拖动仅移动形象。「文字问答」打开文字浮窗，「字幕」显示或隐藏当前播报短句。macOS 桌面端本地合成音频的响度经 `setMouthOpen` 驱动 VRM 口型。静态立绘显示说话状态。

<a id="model-experience"></a>
## 模型体验

### 形象控制

#### 模型看到的内容

语音和文字插件负责提交请求，`shell.overlay` 中的形象渲染不提交消息。

#### token 用量影响

形象文件和动画帧不占用 token。

#### KV Cache 影响

切换形象不改变会话前缀。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 模型选择未做规模与性能校验，超大模型可能卡顿；后续按面数与贴图尺寸提示。
- 数字人功能在当前分支固定关闭，不提供开启入口。
- 眨眼与口型使用通用表达式名（`blink`/`aa`），个别自制模型未定义标准表达式时表情无效但不报错。

### 开发备注

无。
