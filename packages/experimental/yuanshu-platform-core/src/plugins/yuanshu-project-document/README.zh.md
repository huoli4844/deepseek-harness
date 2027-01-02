# 项目文件生成

[English](README.md) | 中文

面向按企业模板交付项目计划、实施方案和验收报告的员工。技能只描述流程；本模块提供模板解析、授权的后台访问、任务缓存、受限 A2UI 表面和人工处理路由。

## 范围

首版支持 DOCX 中 `{{字段名称}}` 占位符，含跨 Word run 的标记、正文、表格段落、页眉页脚、脚注和尾注。同名标记统一填写，保留原包内样式资源。所有已识别标记须填写后才能生成；这只是模板完整性要求，不是新增业务表字段。重复表格行、无标记模板智能识别、Excel/PPT 和 PDF 独立导出不在首版范围。Word 自动域、宏、嵌入对象和外部关系会被拒绝。

## 执行与权限

当前员工身份、租户和有效权限信息必须可核实。项目列表使用既有工作记录项目能力，详情读取 `GET /api/v1/apps/shaoshi/projects/{code}`。知识库资源操作使用当前员工 Bearer 和活跃租户，资源级权限由每次云端请求执行；缺少云端资源授权不能由菜单权限代替。

读取 `GET /api/v1/apps/deepseek-harness/knowledge-bases/collections`、`GET /api/v1/apps/deepseek-harness/knowledge-bases/documents`、`GET /api/v1/apps/deepseek-harness/knowledge-bases/documents/{id}`、`GET /api/v1/apps/deepseek-harness/files/{id}/preview`。人工确认后使用 `POST /api/v1/files/upload`，再以回执文件 ID 调用 `POST /api/v1/knowledge-bases/documents/ingest`。不使用数据库连接或模型提供的 URL。

模型工具只能查询、准备本地草稿和读取结果；生成、下载、上传和关闭由 `/yuanshu-workbench/project-document` 下的同源人工通道执行。原生和嵌入式对话共用同一个界面入口。A2UI 表面来自宿主固定组件目录，客户端验证后使用公共业务弹窗与平台控件渲染，不执行模型传入的组件、样式和动作。

## 本地缓存与恢复

任务按租户和员工 ID 隔离保存在 Harness home 的 `yuanshu-workbench/project-documents/`，目录权限 0700，文件 0600；不保存凭证。写入使用原子替换，草稿、模板快照、生成文件和回执可在重启后恢复。当前会话打开时读取未关闭的任务；明确失败和不确定任务可以在同账号其他对话中恢复。关闭后可通过任务 ID 请求恢复。缓存可能包含企业资料，应按本地企业数据管理要求保管。

上传前先落盘 `uploading`，文件上传成功后先落盘文件 ID 再归档。明确 4xx 拒绝允许重试；网络中断、5xx、缺少回执和中途重启均保守标为 `uncertain`，禁止盲目重试。首版须人工核对云端记录，未提供自动解除不确定状态的操作。单文件压缩大小不超过 8 MiB，解压后不超过 32 MiB，最多 100 个字段、20 个未关闭任务。

## 验收

- 正常：选择授权项目和 DOCX 模板，预填、人工修改、生成、预览、桌面另存和上传归档；上传成功回执显示后才由本人关闭。
- 受限：权限不可核实、项目不可访问、模板无标记或版本改变时不生成正式文件。
- 异常：归档明确拒绝时保留上传文件 ID；重试不重复上传。结果不明确时冻结写入；重启后仍可查看与另存缓存文件。
