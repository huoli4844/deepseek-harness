# 个人网盘条目与 RustFS 对象不一致排查说明

[English](个人网盘条目与RustFS对象不一致排查说明.md) | 中文

## 1. 现象与影响

在元枢工作台「资料中心 → 个人网盘」中，`工作区产物/元枢工业大脑-macOS 2-8d1e6655/` 已显示文件夹和成果文件。该目录显示 4 个直接子条目：2 个 Excel 文件、1 个文本文件、1 个文件夹；页面副标题显示「工作区产物已同步」。个人网盘目录树还显示其他工作区目录。

在 RustFS 管理后台查看 `shaoshi` 租户目录（`tenants/shaoshi`）时，当前可见的一级目录为 `.tenant-drive/`、`2026/`、`dsh/`、`project-documents/`、`shaoshi-business-attachments/`，未看到按工作台名称展示的 `工作区产物/` 和上述成果文件。请后台核对：网盘条目是否对应实际对象、实际对象键与存储桶/前缀是什么、RustFS 控制台查看的位置是否正确。

**目前不能仅凭工作台列表与 RustFS 控制台的可见目录差异断定上传失败或对象丢失。** 网盘 API 返回的是业务条目，RustFS 控制台展示的是对象键前缀；两者未必使用同一可见路径。需要用条目 ID 和后台存储映射核对。工作台页面的「已同步」也不是对 RustFS 对象存在性的独立校验。

## 2. 工作台实际调用的接口

工作台通过本地资料中心代理 `/yuanshu-doclib/drive/*` 转发到元枢后台 `/api/v1/drive/*`。代理保留原查询参数，向后台转发当前员工 `Authorization: Bearer …` 和 `X-Active-Tenant`，上传时转发原始 multipart 请求流与 `Content-Type`。个人网盘请求均使用 `area=personal`，没有显式传 `owner`，由后台根据当前登录员工确定所属空间。

| 工作台操作 | 本地代理 | 后台接口 | 关键参数/请求体 |
|---|---|---|---|
| 展示目录与文件 | `GET /yuanshu-doclib/drive/entries` | `GET /api/v1/drive/entries` | `area=personal&parent=<目录 ID>&page=<从 1 开始>&page_size=100` |
| 创建 `工作区产物`、工作区及子目录 | `POST /yuanshu-doclib/drive/folders` | `POST /api/v1/drive/folders` | `area=personal&parent=<父目录 ID>`；JSON `{"name":"<文件夹名称>"}` |
| 工作区名称变化后重命名目录 | `PATCH /yuanshu-doclib/drive/entries/{id}` | `PATCH /api/v1/drive/entries/{id}` | `area=personal`；JSON `{"name":"<新名称>"}` |
| 上传工作区文件 | `POST /yuanshu-doclib/drive/upload` | `POST /api/v1/drive/upload` | `area=personal&parent=<目标目录 ID>`；multipart 字段 `file` |
| 下载并核查某个条目的字节 | `GET /yuanshu-doclib/drive/entries/{id}/download` | `GET /api/v1/drive/entries/{id}/download` | `area=personal` |

资料中心目录树和右侧列表都从 `GET /api/v1/drive/entries` 读取；右侧按 `data.entries`、`data.path`、`data.total` 展示。页面没有读取 RustFS 管理接口，也没有用 `GET /api/v1/drive/storage` 验证对象。后者是 Swagger 中另一个「列出存储对象」接口，返回原始对象及 `whole_bucket`、分页游标；工作台当前个人网盘列表未调用它。

## 3. 同步与「已同步」的实际含义

工作台启动、切换工作区或检测到工作区目录变化后，会读取当前工作区文件，并按以下规则同步：

1. 在个人网盘根目录下查找或创建 `工作区产物`；再查找或创建 `<工作区显示名称>-<工作区路径摘要>` 目录。当前出现的 `元枢工业大脑-macOS 2-8d1e6655` 属于这种命名。
2. 递归创建工作区子目录；过滤 `.git`、`node_modules`、`.pnpm`、`.cache` 和临时文件等。上传文件名附加前 16 位内容摘要，形如 `文件名__<摘要>.xlsx`，内容变化会生成新版本。
3. 每次上传前调用网盘目录列表。如果同名版本文件已在 `data.entries` 中，客户端直接跳过上传；否则调用 `POST /api/v1/drive/upload`。
4. 上传请求只检查 HTTP 成功以及 JSON `code` 为 `0` 或 `200`。同步过程没有进一步获取 RustFS 对象键、对象校验和或对象读取结果。
5. 整轮扫描没有抛错时，页面状态变为「工作区产物已同步」。该文案代表工作台本轮同步请求已正常结束，**不代表已经从 RustFS 独立读取并验证每个对象**。如果条目已经存在，即使对应对象缺失，客户端也可能跳过上传并显示该状态。

通过对话正式交付的文件还有另一条宿主同步链：同样调用个人网盘的 `entries`、`folders`、`upload`，目标位于上述工作区目录的 `对话交付/` 子目录。普通工作区文件主要由资料中心客户端同步链处理。

## 4. 请后台按同一条目核对

建议使用 `工作区产物/元枢工业大脑-macOS 2-8d1e6655/` 下任意一个 Excel 文件作为样本，记录当前租户、当前员工、文件条目 ID、父目录 ID、文件名和上传时间，再贯通以下检查：

1. **列目录**：以同一员工身份和同一 `X-Active-Tenant` 查询 `GET /api/v1/drive/entries?area=personal&parent=<工作区目录 ID>&page=1&page_size=100`，确认 `data.entries` 中有该文件，记录 `id`、`parent_id`、`owner_id`、`kind`、`size_bytes`、`updated_at`。逐级查根目录、`工作区产物` 和工作区目录的 `id` 与父子关系。
2. **查上传记录**：查对应 `POST /api/v1/drive/upload?area=personal&parent=<目录 ID>` 的服务端日志与回执，确认 multipart 文件已被完整读取、对象存储写入成功、业务条目写入成功，以及两者的提交顺序和失败补偿。只返回 `code=200` 是否可能在对象异步落盘前发生，也请明确。
3. **查存储映射**：依据该条目 ID 在后台数据库或服务内部定位存储桶、完整对象键、文件大小、校验和与存储状态。重点确认 `area=personal`、租户和 `owner_id` 如何映射到 RustFS 桶及前缀。不要直接按工作台显示的中文目录名推断对象键。
4. **查 RustFS**：在上一步确认的**实际桶和完整前缀**下查询该对象；同时核对当前查看的 `tenants/shaoshi` 是否就是网盘使用的桶/前缀。必要时用后台的 `GET /api/v1/drive/storage?folder=<实际前缀>` 或对象存储管理接口比较原始对象列表。
5. **下载验证**：调用 `GET /api/v1/drive/entries/{id}/download?area=personal`，核对 HTTP 状态、返回字节数和内容摘要。若列表有条目但下载 404/空文件/大小不符，问题应沿条目到存储对象的映射及写入链路排查；若下载正常而控制台不可见，应重点核对控制台的桶、前缀、账号权限及对象键编码。
6. **状态契约**：请明确 `POST /drive/upload` 成功回执是否保证对象已持久化并可下载；如果是异步存储，建议返回存储状态或提供对象可用性查询。还需明确目录条目是否仅存在于数据库，空目录是否会在 RustFS 创建真实前缀对象。

## 5. 期望后台给出的结论

请提供一条样本文件的“网盘条目 ID → 租户/owner → 存储桶 → 完整对象键 → 上传回执 → RustFS 查询/下载结果”对应关系，并说明列表和 RustFS 控制台不一致的原因及处理方式。若条目已存在但对象缺失，还需说明如何修复已有条目，并避免后续同步因同名条目存在而跳过补传。

## 6. 核查依据

- 工作台请求与响应校验：`packages/experimental/yuanshu-doclib/src/client/drive/source.ts`
- 工作区目录、摘要命名及跳过逻辑：`packages/experimental/yuanshu-doclib/src/client/drive/sync.ts`
- 同步状态判定：`packages/experimental/yuanshu-doclib/src/client/drive/use-output-sync.ts`
- 资料中心列表展示：`packages/experimental/yuanshu-doclib/src/client/drive/DrivePanel.tsx`
- 本地代理路由与请求透传：`packages/experimental/yuanshu-doclib/src/doclib-proxy.ts`、`packages/experimental/yuanshu-doclib/src/index.ts`
- 对话交付文件的另一条同步链：`packages/experimental/yuanshu-platform-core/src/presented-drive-sync.ts`
- 接口字段契约：工作区 `swagger/openapi.json` 中的 `DriveListing`、`DriveEntry`、`DriveUploadForm`、`DriveRawListing` Schema

本说明基于工作台源码、Swagger 契约和用户描述的实际现象；尚未取得后台数据库记录、上传日志或 RustFS 对象键，因此原因部分均为待核对事项。
