---
description: "元枢「资料库」插件：作为 Harness 独立页面浏览个人工作区文件与项目、公司知识库文档，元枢 REST 调用由宿主代理。"
kind: "package-reference"
---

# 资料库（yuanshu-doclib）

[English](README.md) | 中文

## 概述

元枢「资料库」插件：在 DeepSeek Harness 侧栏提供独立的「资料中心」入口，直接显示在右侧内容区，左侧分类栏 + 右侧内容区，按三类资料浏览企业文档与本地文件。本面板同时提供个人工作区文件浏览器与项目、公司知识库浏览器；宿主代理元枢 REST 调用并在磁盘上执行工作区文件操作，浏览器只调用同源 `/yuanshu-doclib/*` 路由。

## 目标岗位

企业员工与管理者：在个人工作台中像访问文件服务器一样管理个人资料，并查阅项目文件夹与公司制度文件。

## 资料分类与数据范围

| 页签 | 数据来源 | 范围 |
| --- | --- | --- |
| 个人资料 | DSH 平台自身 `workspaceFiles.list` + 宿主工作区文件路由 | 当前会话工作区目录树，可浏览、搜索、排序、新建、上传、下载、重命名、移动、复制、删除与查看属性 |
| 项目文件夹 | 元枢后台知识库集合 + 文档接口 | 选中集合内的文档列表、目录树（由 `directory_path` 前端聚合）、搜索、排序、上传、下载、预览、删除与详情 |
| 公司制度文件 | 元枢后台知识库集合 + 文档接口 | 同上，独立集合选择、目录与搜索状态 |

NAS（网络存储）配置取自后台「外部存储」接口，入口在左侧栏底部的齿轮按钮。

## HTTP 方法与路径（宿主代理）

远端知识库转发到元枢后台，透传 `authorization` 与 `X-Active-Tenant`：

| 方法 | 同源路径 | 上游路径 |
| --- | --- | --- |
| GET | `/yuanshu-doclib/collections` | `/api/v1/knowledge-bases/collections` |
| GET | `/yuanshu-doclib/documents` | `/api/v1/knowledge-bases/documents` |
| GET | `/yuanshu-doclib/documents/{id}` | `/api/v1/knowledge-bases/documents/{id}` |
| DELETE | `/yuanshu-doclib/documents/{id}` | `/api/v1/knowledge-bases/documents/{id}` |
| POST | `/yuanshu-doclib/documents/ingest` | `/api/v1/knowledge-bases/documents/ingest` |
| GET | `/yuanshu-doclib/files/{fileId}/preview` | `/api/v1/files/{fileId}/preview` |
| POST | `/yuanshu-doclib/files/upload` | `/api/v1/files/upload`（multipart 流式转发） |
| GET / PUT | `/yuanshu-doclib/storage/config` | `/api/v1/files/storage/external/config` |
| GET | `/yuanshu-doclib/storage/health` | `/api/v1/files/storage/external/health` |

本地工作区由宿主直接操作磁盘（不经过元枢后台）。每个请求都带 `session` 与 `root`，宿主校验会话工作区根一致，并对真实路径做前缀检查，拒绝符号链接越界：

| 方法 | 同源路径 | 作用 |
| --- | --- | --- |
| POST | `/yuanshu-doclib/workspace/mkdir` | 新建文件夹 |
| POST | `/yuanshu-doclib/workspace/rename` | 重命名 |
| POST | `/yuanshu-doclib/workspace/move` | 移动（跨卷退化为复制后删除） |
| POST | `/yuanshu-doclib/workspace/copy` | 复制（同目录自动使用「副本」命名） |
| POST | `/yuanshu-doclib/workspace/delete` | 递归删除（拒绝删除工作区根） |
| POST | `/yuanshu-doclib/workspace/upload` | 原始字节流上传，单文件上限 2 GiB |
| GET | `/yuanshu-doclib/workspace/download` | 下载原始字节流 |
| GET | `/yuanshu-doclib/workspace/stat` | 属性（名称、类型、大小、修改时间） |

## 文件动作

### 个人资料（本地文件）

| 手势 | 行为 |
| --- | --- |
| 双击文件夹行 / 点击名称 | 进入子目录 |
| 单击文件名称 | 打开应用内预览：图片、PDF、Office（doc/docx/xls/xlsx/ppt/pptx 由宿主转 PDF）与文本内联展示，压缩包等降级为下载说明；预览弹窗内可「下载到本地」或打开「详情」 |
| 双击文件行 | 用系统默认应用打开（`remote.session.openWorkspacePath`） |
| 表头列边界 | 左右拖动调整类型、大小列宽，名称列占用剩余宽度 |
| 工具栏 / 右键 | 新建文件夹、上传（可多选文件）、刷新、按名称/类型/大小排序、当前目录搜索 |
| 多选后工具栏 / 右键 | 批量下载、复制、移动、删除 |
| 右键文件 | 打开、打开所在文件夹、下载、重命名、移动、复制、删除、属性、复制名称、复制路径 |
| 右键文件夹 | 打开、重命名、移动、复制、删除、属性、复制名称、复制路径 |

删除必须二次确认；重命名、移动与复制通过弹窗输入名称或目标目录。下载经桌面 `fileActions.save(source, 'saveAs')` 弹出系统保存位置，Web 端退回浏览器下载。单击打开预览与双击默认应用打开共存：预览延迟 300ms 触发，双击时取消。

### 项目文件夹 / 公司制度文件（远端文档）

| 手势 | 行为 |
| --- | --- |
| 点击文档行 / 标题 | 打开应用内预览：doc/docx/xls/xlsx/ppt/pptx 经宿主 `officeKit` 转 PDF 内联展示，所有类型均可在弹窗内「下载到本地」；「详情」进入原字段详情弹窗 |
| 表头列边界 | 左右拖动调整目录、密级、更新时间列宽，标题列占用剩余宽度 |
| 工具栏上传 | 先 `POST /files/upload` 取得文件 ID，再 `POST /documents/ingest` 导入当前集合与目录 |
| 表头 / 排序下拉 | 按标题、目录、密级、更新时间排序（本地排序当前索引后再分页） |
| 多选后工具栏 / 右键 | 批量删除（逐份 `DELETE /documents/{id}`），删除前二次确认 |
| 右键下载 | 桌面另存对话框，字节来自 `/files/{fileId}/preview` |
| 右键预览原文 / 属性 | 打开应用内预览 / 文档详情 |
| 右键复制名称 / 复制目录 | 写入剪贴板 |

### 个人网盘与公共网盘

员工可浏览个人和公共空间目录，通过网盘列表、上传与下载接口处理文件。宿主转发当前员工令牌和租户，公共空间的上传权限由后台判定。对话中可按当前员工身份查找、下载和上传文件；下载保存到当前工作区的 `downloads` 目录，上传只读取当前工作区内的文件。

当前工作区根目录及其子目录中的文件会监听变化并同步到个人网盘 `工作区产物/<工作区显示名称>-<路径摘要>/`，保留原目录结构。显示名称取元枢工作台的工作区标题；标题修改后会重命名原网盘文件夹，保留其中已有文件，路径摘要用于区分同名工作区。每 15 秒补查一次，覆盖监听断线或暂时漏掉的变化。Git、依赖缓存和临时文件不会同步。对话通过 `present` 正式交付且位于当前工作区内的文件也会同步到对应目录下的 `对话交付/`。网盘上传没有覆盖同名文件的接口，因此文件名加入内容摘要：内容更新时生成新版本，内容相同时跳过重复上传。工作台须保持运行并登录；存储不可用或授权失败时显示错误，并在后续检查时重试。

验收示例：有网盘权限的员工能看到两个空间、把指定文件下载到当前工作区并添加到对话；在工作区根目录或普通子目录新建文件后，文件变化触发上传；原文件内容更新后新增一份摘要不同的版本，重复检查不会生成第二份。对话正式交付工作区内的文件会进入“对话交付”。无权限时按后台回执提示失败。

## 边界

- 远端知识库只开放上传、下载、预览、删除；线上重命名与移动接口当前返回 500，界面不提供这两个动作。
- 个人资料的写操作仅限当前会话工作区根目录内，路径逐段校验并解析真实路径，拒绝 `..`、绝对路径与符号链接越界。
- 唯一的知识库配置写入口是 NAS（外部存储）配置；凭证留空时沿用服务端已有密钥，不回显明文。
- 应用内预览把上游或本地字节流转为本地 Blob 地址（图片、PDF、Office 转换后的 PDF）或解码后的文本；Office 原始字节经同源 `POST /yuanshu-doclib/office/pdf?ext=` 交给宿主 `officeKit` 转换（转换结果不缓存到磁盘，上限 64MB，服务不可用时回退下载说明）；关闭预览时立即释放地址，不留存。
- 预览弹窗标题栏可拖动；「独立窗口」另开同源 `/yuanshu-doclib/window` 系统窗口（桌面壳放行），可移到应用窗口之外，窗口页自带下载与 Esc 关闭。本地工作区文件没有系统级窗口入口。
- 目录树由当前集合文档的 `directory_path` 前端聚合（最多读取 1000 份），后台目录节点接口返回空列表，暂不用于浏览。

## Model Experience

无：本包在浏览器中呈现宿主数据，不向模型请求添加任何内容。

#### KV 缓存影响

无。

## 独立插件运行

客户端自行注册页面和文案，不依赖元枢工作台页面。工作台原资料入口跳转此页面；项目管理继续复用本包模板浏览组件。文件成果同步由资料插件唯一持有，启用插件后可在后台运行；禁用插件时释放挂载和监听。云端资料继续要求有效的元枢登录身份和租户授权。

## 工作方法

左侧新增工作方法，切换后显示各业务静态链路，支持按链路切换流程图谱；切回其他分类恢复资料浏览。页面与图谱数据层位于本包 work-methods、procurement-chain、business-flow；统一图表实现移到 charts，原工作台路径只留兼容出口。图谱查询沿用已登录账号的宿主授权代理。
