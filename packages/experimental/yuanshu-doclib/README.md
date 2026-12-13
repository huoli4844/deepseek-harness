---
description: "YuanShu document-library panel: browse personal workspace files plus project and company knowledge-base documents as an independent Harness panel, with YuanShu REST calls proxied by the Host."
kind: "package-reference"
---

# Document Library (yuanshu-doclib)

English | [中文](README.zh.md)

## Summary

The YuanShu "Document Library" panel registers an independent Document Center entry in the Harness sidebar, with a category sidebar on the left and a content area on the right, browsing enterprise documents and local files across three material categories. It provides a personal workspace file browser plus project and company knowledge-base browsers. The Host proxies YuanShu REST calls and performs workspace file operations on disk; the browser only calls same-origin `/yuanshu-doclib/*` routes.

## Target roles

Employees and managers: manage personal materials in the personal workbench like a file server, and consult project folders and company policy documents.

## Material categories and data scope

| Tab | Data source | Scope |
| --- | --- | --- |
| Personal files | DSH platform's own `workspaceFiles.list` + Host workspace file routes | Current session workspace directory tree: browse, search, sort, create, upload, download, rename, move, copy, delete, and view properties |
| Project folders | YuanShu backend knowledge-base collections + document APIs | Document list, directory tree (aggregated in the frontend from `directory_path`), search, sort, upload, download, preview, delete, and details within the selected collection |
| Company policy documents | YuanShu backend knowledge-base collections + document APIs | Same as above with independent collection selection, directory, and search state |

The NAS (network-attached storage) configuration comes from the backend "external storage" API; the entry is the gear button at the bottom of the left sidebar.

## HTTP methods and paths (Host proxy)

Remote knowledge-base requests are forwarded to the YuanShu backend, passing through `authorization` and `X-Active-Tenant`:

| Method | Same-origin path | Upstream path |
| --- | --- | --- |
| GET | `/yuanshu-doclib/collections` | `/api/v1/knowledge-bases/collections` |
| GET | `/yuanshu-doclib/documents` | `/api/v1/knowledge-bases/documents` |
| GET | `/yuanshu-doclib/documents/{id}` | `/api/v1/knowledge-bases/documents/{id}` |
| DELETE | `/yuanshu-doclib/documents/{id}` | `/api/v1/knowledge-bases/documents/{id}` |
| POST | `/yuanshu-doclib/documents/ingest` | `/api/v1/knowledge-bases/documents/ingest` |
| GET | `/yuanshu-doclib/files/{fileId}/preview` | `/api/v1/files/{fileId}/preview` |
| POST | `/yuanshu-doclib/files/upload` | `/api/v1/files/upload` (multipart streaming forward) |
| GET / PUT | `/yuanshu-doclib/storage/config` | `/api/v1/files/storage/external/config` |
| GET | `/yuanshu-doclib/storage/health` | `/api/v1/files/storage/external/health` |

The local workspace is operated on disk directly by the Host (not through the YuanShu backend). Every request carries `session` and `root`; the Host verifies that the session workspace root matches, prefix-checks the real path, and rejects symlink escapes:

| Method | Same-origin path | Purpose |
| --- | --- | --- |
| POST | `/yuanshu-doclib/workspace/mkdir` | Create a folder |
| POST | `/yuanshu-doclib/workspace/rename` | Rename |
| POST | `/yuanshu-doclib/workspace/move` | Move (falls back to copy-then-delete across volumes) |
| POST | `/yuanshu-doclib/workspace/copy` | Copy (same-directory copies automatically use a "copy" name) |
| POST | `/yuanshu-doclib/workspace/delete` | Recursive delete (deleting the workspace root is refused) |
| POST | `/yuanshu-doclib/workspace/upload` | Raw byte-stream upload, 2 GiB per-file limit |
| GET | `/yuanshu-doclib/workspace/download` | Download raw bytes |
| GET | `/yuanshu-doclib/workspace/stat` | Properties (name, type, size, modification time) |

## File actions

### Personal files (local workspace)

| Gesture | Behavior |
| --- | --- |
| Double-click a folder row / click the name | Enter the subdirectory |
| Single-click a file name | Open the in-app preview: images, PDF, Office (doc/docx/xls/xlsx/ppt/pptx converted to PDF by the Host), and text shown inline; archives and other types fall back to a download hint; the preview dialog offers "download to local" or "details" |
| Double-click a file row | Open with the system default application (`remote.session.openWorkspacePath`) |
| Header column borders | Drag left/right to adjust the type and size column widths; the name column takes the remaining width |
| Toolbar / right-click | New folder, upload (multi-select), refresh, sort by name/type/size, search in the current directory |
| Toolbar / right-click after multi-select | Batch download, copy, move, delete |
| Right-click a file | Open, open containing folder, download, rename, move, copy, delete, properties, copy name, copy path |
| Right-click a folder | Open, rename, move, copy, delete, properties, copy name, copy path |

Deletion requires a second confirmation; rename, move, and copy enter the name or target directory through a dialog. Downloads go through the desktop `fileActions.save(source, 'saveAs')` system save dialog, and the Web client falls back to browser download. Single-click preview and double-click default-application open coexist: the preview is delayed by 300ms and cancelled on double-click.

### Project folders / company policy documents (remote documents)

| Gesture | Behavior |
| --- | --- |
| Click a document row / title | Open the in-app preview: doc/docx/xls/xlsx/ppt/pptx are converted to PDF by the Host `officeKit` and shown inline; every type can "download to local" inside the dialog; "details" opens the original-field details dialog |
| Header column borders | Drag left/right to adjust the directory, classification, and update-time column widths; the title column takes the remaining width |
| Toolbar upload | First `POST /files/upload` to obtain a file id, then `POST /documents/ingest` to import it into the current collection and directory |
| Header / sort dropdown | Sort by title, directory, classification, or update time (local sort of the current index before pagination) |
| Toolbar / right-click after multi-select | Batch delete (one `DELETE /documents/{id}` each) with a second confirmation before deletion |
| Right-click download | Desktop save-as dialog; bytes come from `/files/{fileId}/preview` |
| Right-click preview source / properties | Open the in-app preview / document details |
| Right-click copy name / copy directory | Write to the clipboard |

### Personal and shared drive

Employees can browse personal and shared drive folders using `GET /api/v1/drive/entries`, upload a selected file using `POST /api/v1/drive/upload`, and download using `GET /api/v1/drive/entries/{id}/download`. The Host forwards the current employee Bearer token and tenant. The shared drive is visible to authorized team members; server permissions decide whether an upload succeeds. The workbench conversation exposes list, download, and upload actions for the current employee. Downloads are saved under the active workspace `downloads` folder; uploads can only read files inside that workspace.

Files in the active workspace root and its subfolders are watched and uploaded to the personal drive under `工作区产物/<workspace display title>-<path hash>/`, preserving their directory structure. Renaming a workspace renames the existing drive folder while retaining its contents; the path hash distinguishes workspaces with the same title. A 15-second scan covers disconnected watches and missed changes. Git metadata, dependency caches, and temporary files are skipped. Files formally delivered through `present` from within the active workspace are also copied into its `对话交付` folder. The drive API has no content replacement operation, so content hashes in filenames preserve updated versions and prevent duplicate uploads. The workbench must be running and the employee signed in. Storage or authorization failures are retried on later checks.

Acceptance examples: an employee with drive access sees both spaces, downloads a selected file into the current workspace, and can attach a drive file to the active conversation. A file created in the workspace root or an ordinary subfolder triggers an upload; changing its content adds one distinct version, while rechecking unchanged content does not create another copy. A formally presented workspace file appears under `对话交付`. An employee without access receives the server's permission failure.

## Boundaries

- The remote knowledge base only exposes upload, download, preview, and delete; the online rename and move APIs currently return 500, so the UI does not offer those two actions.
- Write operations on personal files stay inside the current session workspace root; paths are validated segment by segment and resolved to real paths, rejecting `..`, absolute paths, and symlink escapes.
- The only knowledge-base configuration write entry is the NAS (external storage) configuration; when credentials are left empty, the server's existing keys are reused and never echoed back in plaintext.
- The in-app preview turns upstream or local byte streams into local Blob URLs (images, PDFs, Office-converted PDFs) or decoded text; raw Office bytes go through the same-origin `POST /yuanshu-doclib/office/pdf?ext=` to the Host `officeKit` for conversion (conversion results are not cached to disk, capped at 64MB, falling back to a download hint when the service is unavailable); the URL is released immediately when the preview closes and never retained.
- The preview dialog title bar is draggable; "standalone window" opens a same-origin `/yuanshu-doclib/window` system window (allowed by the desktop shell) that can move outside the application window; the window page has its own download and Esc close. Local workspace files have no system-level window entry.
- The directory tree is aggregated in the frontend from the current collection documents' `directory_path` (at most 1000 documents read); the backend directory-node API returns an empty list and is not used for browsing yet.

## Model Experience

None, as this package renders Host data in the browser and adds nothing to model requests.

#### KV Cache effect

None.

### 本体节点的单条关联试查

流程维护人员在「本体数据 → 数据关联」选定一个节点。从知识集合选择文档后，点击「读取条款原文」选择一个段落。宿主按员工身份读取 GET /api/v1/knowledge-bases/documents/{id} 及其 /reading 子资源。保存时将段落定位、租户、SHA-256 和文档更新时间写入当前 OWL。再次测试会提示正文变化、文档更新或读取权限问题。缺少可识别正文时可保留文档级关联。

受控文档版本能力使用 GET /api/v1/apps/shaoshi/controlled-documents/{id}/versions。映射目标可选当前节点或其参数，返回字段可选版本总数或列表。测试时可手动输入 ID，也可按文件编号通过 GET /api/v1/apps/shaoshi/controlled-documents 分页搜索，核对编号和名称后选定一份文档，再点击「测试此关联」查看版本结果。试查使用当前租户和员工权限，业务样例仅在当前面板显示。

在流程节点的「数据关联」中，先选「办理前准备的输入」或「本步应交付的输出」中的具体参数，再选接口、知识库成果文件或少仕业务表单字段。保存后重开 OWL 可继续维护。表单字段按 Swagger 请求契约核对，实际填报状态需要对应的业务记录。模型声明了唯一的顺序调用位置时，面板也会提示直接相邻的办理步骤。

## 项目文档模板浏览

客户端导出的 `ProjectTemplateBrowser` 为项目管理提供体系文件模板选择：左侧读取当前员工可访问的知识库和可展开的文件目录树，右侧内联预览图片、PDF、文本及经本地转换的 Office 文件。优先按知识库名称识别体系文件集合，员工仍可手动选择。搜索、分批读取目录、详情和原文件读取继续使用已授权的知识库代理。左右分栏可拖动分隔线调整宽度，分隔线也支持方向键。

点击“根据此文件生成本项目文件”只读取原始文件并调用工作台的草稿准备回调，保留原文件名，不修改或删除源文件。Office 转换仅用于预览，草稿附件保留原始文件。提示语含项目名称、编码、阶段及模板来源，由员工检查后点击发送；后续生成内容、输出路径及上传确认沿用 A2UI 流程。

正常验收：选取模板后可预览，按钮将原附件和项目提示语加入当前原生对话输入框，原有草稿和附件保留。受限验收：无权限、原文件缺失或输入框正在发送时明确提示并允许重试；切换项目取消旧读取，不自动发送或执行生成。

The plugin owns its locale and output-sync mount. The workbench links to this independent panel; project template components remain exported for reuse. Disabling the plugin releases its contributions and directory watchers. Enterprise documents still require the current account and tenant authorization.

The Document Center now owns Work Methods, including static business chains and the authorized flow-graph browser. Its charts directory is the shared chart implementation; old workbench paths are compatibility exports only.

### 紧凑协作关系图

共享 `agent-network` 图表支持 `layout: radial`，供原生右侧栏展示实际会话关系。此布局使用主题配色与节点标签，不绘制装饰球体和虚构节点；切换 Harness 深浅色主题时同步刷新图表颜色。
