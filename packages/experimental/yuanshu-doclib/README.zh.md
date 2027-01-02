---
description: "元枢「资料库」插件：作为 Harness 独立页面浏览网盘与项目、公司知识库文档，元枢 REST 调用由宿主代理。"
kind: "package-bundle"
---

# 资料库（yuanshu-doclib）

[English](README.md) | 中文

## 概述

元枢「资料库」插件在 Harness 侧栏提供独立的「资料中心」入口，默认打开个人网盘，并提供公共网盘与项目文件夹。公司制度文件和本体数据分类入口暂时隐藏。宿主代理元枢 REST 调用，浏览器通过同源路由访问。

## 目录

- [目标岗位](#target-roles)
- [资料分类与数据范围](#material-categories-and-data-scope)
- [HTTP 方法与路径（宿主代理）](#http-methods-and-paths-host-proxy)
- [文件动作](#file-actions)
- [边界](#boundaries)
- [项目文档模板浏览](#project-templates)
- [独立插件运行](#independent-plugin-operation)
- [Model Experience](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)

## 目标岗位

<a id="target-roles"></a>

企业员工与管理者：管理个人和公共网盘文件，并查阅项目文件夹与公司制度文件。

## 资料分类与数据范围

<a id="material-categories-and-data-scope"></a>

| 页签 | 数据来源 | 范围 |
| --- | --- | --- |
| 个人网盘 / 公共网盘 | 元枢后台网盘接口 | 当前员工和租户授权范围内的文件与目录 |
| 项目文件夹 | 元枢后台知识库集合 + 文档接口 | 选中集合内的文档列表、目录树（由 `directory_path` 前端聚合）、搜索、排序、上传、下载、预览、删除与详情 |
| 公司制度文件 | 元枢后台知识库集合 + 文档接口 | 同上，独立集合选择、目录与搜索状态 |

NAS（网络存储）配置取自后台「外部存储」接口，入口在左侧栏底部的齿轮按钮。

## HTTP 方法与路径（宿主代理）

<a id="http-methods-and-paths-host-proxy"></a>

远端知识库转发到元枢后台，透传 `authorization` 与 `X-Active-Tenant`：

| 方法 | 同源路径 | 上游路径 |
| --- | --- | --- |
| GET | `/yuanshu-doclib/drive/entries` | `/api/v1/drive/entries` |
| GET | `/yuanshu-doclib/drive/entries/{id}/download` | `/api/v1/drive/entries/{id}/download` |
| GET | `/yuanshu-doclib/collections` | `/api/v1/knowledge-bases/collections` |
| GET | `/yuanshu-doclib/documents` | `/api/v1/knowledge-bases/documents` |
| GET | `/yuanshu-doclib/documents/{id}` | `/api/v1/knowledge-bases/documents/{id}` |
| GET | `/yuanshu-doclib/documents/{id}/reading` | `/api/v1/knowledge-bases/documents/{id}/reading` |
| DELETE | `/yuanshu-doclib/documents/{id}` | `/api/v1/knowledge-bases/documents/{id}` |
| POST | `/yuanshu-doclib/documents/ingest` | `/api/v1/knowledge-bases/documents/ingest` |
| GET | `/yuanshu-doclib/files/{fileId}/preview` | `/api/v1/files/{fileId}/preview` |
| POST | `/yuanshu-doclib/files/upload` | `/api/v1/files/upload`（multipart 流式转发） |
| GET / PUT | `/yuanshu-doclib/storage/config` | `/api/v1/files/storage/external/config` |
| GET | `/yuanshu-doclib/storage/health` | `/api/v1/files/storage/external/health` |

宿主直接在本机磁盘上处理工作区请求。每个请求都带 `session` 与 `root`。宿主校验 `root` 的真实路径与会话授权的本机根目录一致，并拒绝符号链接越界。即使路径相同，远程根目录也不授予本机文件访问权限。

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

<a id="file-actions"></a>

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

有效租户成员可列出和下载本人网盘及租户公共网盘中的文件。项目文件夹按知识集合可见范围和文档敏感级别读取，原件预览仅限可见文档关联的文件。成员可重命名或移动自己创建的网盘文件和文件夹。上传、新建和删除仍需相应操作权限。

员工可浏览个人和公共空间目录，通过网盘列表、上传与下载接口处理文件。宿主转发当前员工令牌和租户，公共空间的上传权限由后台判定。对话中可按当前员工身份查找、下载和上传文件；下载保存到当前工作区的 `downloads` 目录，上传只读取当前工作区内的文件。

元枢 API 请求地址由固定配置 `config/yuanshu.json` 的 `endpoints.doclibApi` 提供，插件配置 `apiUrl` 可显式覆盖。宿主请求会携带当前员工令牌和 `X-Active-Tenant`。

资料插件启用且员工已登录时，当前工作区根目录及其子目录中的文件会监听变化并同步到上述服务的个人网盘 `工作区产物/<工作区显示名称>-<路径摘要>/`，保留原目录结构。显示名称取元枢工作台的工作区标题；标题修改后会重命名原网盘文件夹，保留其中已有文件，路径摘要用于区分同名工作区。每 15 秒补查一次，覆盖监听断线或暂时漏掉的变化。Git、依赖缓存和临时文件不会同步。对话通过 `present` 正式交付且位于当前工作区内的文件也会同步到对应目录下的 `对话交付/`。网盘上传没有覆盖同名文件的接口，因此文件名加入内容摘要：内容更新时生成新版本，内容相同时跳过重复上传。停用 `yuanshu-doclib` 插件会停止此同步及网盘访问；工作区文件仍保留在本机，已经上传的文件仍留在远端。

验收示例：有网盘权限的员工能看到两个空间、把指定文件下载到当前工作区并添加到对话；在工作区根目录或普通子目录新建文件后，文件变化触发上传；原文件内容更新后新增一份摘要不同的版本，重复检查不会生成第二份。对话正式交付工作区内的文件会进入“对话交付”。无权限时按后台回执提示失败。

## 边界

<a id="boundaries"></a>

- 远端知识库只开放上传、下载、预览、删除；线上重命名与移动接口当前返回 500，界面不提供这两个动作。
- 宿主工作区文件路由的写操作仅限当前会话工作区根目录内，路径逐段校验并解析真实路径，拒绝 `..`、绝对路径与符号链接越界。
- 唯一的知识库配置写入口是 NAS（外部存储）配置；凭证留空时沿用服务端已有密钥，不回显明文。
- 应用内预览把上游或本地字节流转为本地 Blob 地址（图片、PDF、Office 转换后的 PDF）或解码后的文本；Office 原始字节经同源 `POST /yuanshu-doclib/office/pdf?ext=` 交给宿主 `officeKit` 转换（转换结果不缓存到磁盘，上限 64MB，服务不可用时回退下载说明）；关闭预览时立即释放地址，不留存。
- 预览弹窗标题栏可拖动；「独立窗口」另开同源 `/yuanshu-doclib/window` 系统窗口（桌面壳放行），可移到应用窗口之外，窗口页自带下载与 Esc 关闭。本地工作区文件没有系统级窗口入口。
- 目录树由当前集合文档的 `directory_path` 前端聚合（最多读取 1000 份），后台目录节点接口返回空列表，暂不用于浏览。

### 本体节点的单条关联试查

流程维护人员在「本体数据 → 数据关联」选定一个节点。从知识集合选择文档后，点击「读取条款原文」选择一个段落。宿主按员工身份读取 GET /api/v1/knowledge-bases/documents/{id} 及其 /reading 子资源。保存时将段落定位、租户、SHA-256 和文档更新时间写入当前 OWL。再次测试会提示正文变化、文档更新或读取权限问题。缺少可识别正文时可保留文档级关联。

受控文档版本能力使用 GET /api/v1/apps/shaoshi/controlled-documents/{id}/versions。映射目标可选当前节点或其参数，返回字段可选版本总数或列表。测试时可手动输入 ID，也可按文件编号通过 GET /api/v1/apps/shaoshi/controlled-documents 分页搜索，核对编号和名称后选定一份文档，再点击「测试此关联」查看版本结果。试查使用当前租户和员工权限，业务样例仅在当前面板显示。

在流程节点的「数据关联」中，先选「办理前准备的输入」或「本步应交付的输出」中的具体参数，再选接口、知识库成果文件或少仕业务表单字段。保存后重开 OWL 可继续维护。表单字段按 Swagger 请求契约核对，实际填报状态需要对应的业务记录。模型声明了唯一的顺序调用位置时，面板也会提示直接相邻的办理步骤。

## 项目文档模板浏览

<a id="project-templates"></a>

客户端导出的 `ProjectTemplateBrowser` 为项目管理提供体系文件模板选择：左侧读取当前员工可访问的知识库和可展开的文件目录树，右侧内联预览图片、PDF、文本及经本地转换的 Office 文件。优先按知识库名称识别体系文件集合，员工仍可手动选择。搜索、分批读取目录、详情和原文件读取继续使用已授权的知识库代理。左右分栏可拖动分隔线调整宽度，分隔线也支持方向键。

点击“根据此文件生成本项目文件”只读取原始文件并调用工作台的草稿准备回调，保留原文件名，不修改或删除源文件。Office 转换仅用于预览，草稿附件保留原始文件。提示语含项目名称、编码、阶段及模板来源，由员工检查后点击发送；后续生成内容、输出路径及上传确认沿用 A2UI 流程。

正常验收：选取模板后可预览，按钮将原附件和项目提示语加入当前原生对话输入框，原有草稿和附件保留。受限验收：无权限、原文件缺失或输入框正在发送时明确提示并允许重试；切换项目取消旧读取，不自动发送或执行生成。

## 独立插件运行

<a id="independent-plugin-operation"></a>

客户端自行注册页面和文案，不依赖元枢工作台页面。工作台原资料入口跳转此页面；项目管理继续复用本包模板浏览组件。文件成果同步由资料插件唯一持有，启用插件后可在后台运行；禁用插件时释放挂载和监听。云端资料继续要求有效的元枢登录身份和租户授权。

### 岗位业务流程视图

`RoleBusinessFlow` 按岗位角色映射到已发布流程标识并渲染 `BusinessFlowScreen`。业务流程图谱使用 SVG 图谱渲染（SVG 图标、连线标签、选中节点高亮），并从 `/yuanshu-workbench/business-flows/{key}/counts` 读取节点业务数量；数量读取失败时保留图谱，不伪造零计数。指定流程标识时直接读取流程详情，不再依赖流程列表返回。流程目录、节点数量与人力流程统一经工作台代理读取少仕业务流程接口，经营岗位省略流程标识以便在所有可访问流程间切换。图谱仅只读展示。

### 紧凑协作关系图

共享 `agent-network` 图表支持 `layout: radial`，供原生右侧栏展示实际会话关系。此布局使用主题配色与节点标签，不绘制装饰球体和虚构节点；切换 Harness 深浅色主题时同步刷新图表颜色。

共享图表同时支持 `ontology-graph` 规格：`mode: 3d` 使用可旋转、拖动节点、滚轮缩放的 Canvas 三维视图展示企业本体图谱，`flat` 模式由 ECharts 绘制二维关系图。节点按过程、对象、状态着色，筛选与高亮状态随规格同步更新。

<a id="model-experience"></a>
## Model Experience

无：本包在浏览器中呈现宿主数据，不向模型请求添加任何内容。

#### KV 缓存影响

无。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 预览和下载取决于当前员工的文件权限。选择项目模板只会准备草稿，员工仍需自行发送。

### 开发备注

无。
