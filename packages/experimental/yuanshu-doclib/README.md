---
description: "YuanShu document-library panel: browse personal workspace files plus project and company knowledge-base documents inside the YuanShu workbench, with YuanShu REST calls proxied by the Host."
kind: "package-reference"
---

# Document Library (yuanshu-doclib)

English | [中文](README.zh.md)

## Summary

The YuanShu "Document Library" panel embeds into the "Organization & Collaboration" group of the YuanShu workbench, with a category sidebar on the left and a content area on the right, browsing enterprise documents and local files across three material categories. It provides a personal workspace file browser plus project and company knowledge-base browsers. The Host proxies YuanShu REST calls and performs workspace file operations on disk; the browser only calls same-origin `/yuanshu-doclib/*` routes.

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
