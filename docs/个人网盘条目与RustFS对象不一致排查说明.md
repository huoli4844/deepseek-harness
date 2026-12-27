# Investigating discrepancies between personal drive entries and RustFS objects

English | [中文](个人网盘条目与RustFS对象不一致排查说明.zh.md)

## 1. Symptoms and impact

The personal drive in the YuanShu document center showed `工作区产物/元枢工业大脑-macOS 2-8d1e6655/` with two Excel files, one text file and a folder. The subtitle reported “工作区产物已同步”. The tree also showed other workspaces.

The RustFS console for `tenants/shaoshi` showed `.tenant-drive/`, `2026/`, `dsh/`, `project-documents/` and `shaoshi-business-attachments/`. The displayed workspace path and files were absent. Check which objects back the entries and which bucket and prefix the console should show.

**Different visible paths alone cannot establish upload failure or object loss.** The drive API lists logical entries. RustFS lists key prefixes. Compare entry IDs against backend storage mappings. The sync label alone gives no independent evidence of object availability.

## 2. Workbench requests

The local `/yuanshu-doclib/drive/*` proxy forwards to `/api/v1/drive/*` with the original query, current employee `Authorization: Bearer …` and `X-Active-Tenant` headers. It forwards the multipart stream and Content-Type on upload. Personal drive requests specify `area=personal` and omit owner. The backend resolves ownership from the signed-in employee.

| Operation | Local proxy | Backend | Parameters or body |
|---|---|---|---|
| List entries | `GET /yuanshu-doclib/drive/entries` | `GET /api/v1/drive/entries` | `area=personal&parent=<folder ID>&page=<one-based page>&page_size=100` |
| Create workspace folders | `POST /yuanshu-doclib/drive/folders` | `POST /api/v1/drive/folders` | `area=personal&parent=<parent ID>` and JSON `{"name":"<folder name>"}` |
| Rename a workspace directory | `PATCH /yuanshu-doclib/drive/entries/{id}` | `PATCH /api/v1/drive/entries/{id}` | `area=personal` and JSON `{"name":"<new name>"}` |
| Upload a file | `POST /yuanshu-doclib/drive/upload` | `POST /api/v1/drive/upload` | `area=personal&parent=<destination ID>` and multipart field `file` |
| Download bytes | `GET /yuanshu-doclib/drive/entries/{id}/download` | `GET /api/v1/drive/entries/{id}/download` | `area=personal` |

The tree and list read `GET /api/v1/drive/entries`. The list uses `data.entries`, `data.path` and `data.total`. Neither calls RustFS administration or `GET /api/v1/drive/storage`. The latter lists raw objects, `whole_bucket` and pagination cursors.

## 3. What sync status means

On startup, workspace change or a detected directory change, the workbench scans files and follows these rules.

1. Find or create `工作区产物` in the personal drive root and a child named `<workspace display name>-<workspace path digest>`. The observed directory follows this naming scheme.
2. Create subdirectories recursively, skipping `.git`, `node_modules`, `.pnpm`, `.cache` and temporary files. Upload names include the first 16 digest characters, as in `filename__<digest>.xlsx`. Content changes create a new version.
3. List entries before upload. An existing version name in `data.entries` skips upload. Otherwise call `POST /api/v1/drive/upload`.
4. Check HTTP success and JSON `code` equal to `0` or `200`. Sync does not retrieve RustFS keys, checksums or object contents.
5. A scan without exceptions displays “工作区产物已同步”. **This confirms completion of the requests only.** A matching entry can skip upload even when the object is unavailable.

Chat deliveries use a separate Host path through the same personal drive entries, folders and upload endpoints under `对话交付/` in the workspace directory. The document center client handles ordinary workspace output.

## 4. Trace one entry through storage

Choose one Excel file from the reported folder. Record the tenant, employee, file entry ID, parent ID, name and upload time.

1. **List entries.** With the same employee and `X-Active-Tenant`, read `GET /api/v1/drive/entries?area=personal&parent=<workspace ID>&page=1&page_size=100`. Find the file and record `id`, `parent_id`, `owner_id`, `kind`, `size_bytes` and `updated_at`. Verify the parent links through the root, output folder and workspace.
2. **Inspect the upload receipt.** Compare the service logs and response for `POST /api/v1/drive/upload?area=personal&parent=<folder ID>`. Check completion of multipart reading, object storage and entry creation, their order and failure handling. Establish whether `code=200` can precede asynchronous persistence.
3. **Resolve storage.** Use the entry ID to locate the bucket, complete key, size, checksum and storage status through backend records. Verify how `area=personal`, tenant and `owner_id` determine the prefix independently of the displayed name.
4. **Compare RustFS.** Inspect the **actual bucket and prefix**. Check whether `tenants/shaoshi` matches. Compare raw listings through `GET /api/v1/drive/storage?folder=<actual prefix>` or the authorized storage console as needed.
5. **Download.** Check HTTP status, byte count and digest for `GET /api/v1/drive/entries/{id}/download?area=personal`. A 404, empty body or size mismatch points to mapping or storage checks. A successful download calls for checking the console bucket, prefix, access and key encoding.
6. **Confirm guarantees.** Establish whether upload success guarantees durability and download availability. Asynchronous storage needs a status field or availability query. Verify whether folders exist only in the database and whether empty folders create prefix objects.

## 5. Expected findings

Report one entry ID with its tenant, owner, bucket, full key, upload receipt, RustFS listing and download result. Explain the discrepancy and remedy. If an entry lacks an object, specify how to repair it and prevent the existing name from blocking a later upload.

## 6. Evidence

- Request and response checks in `packages/experimental/yuanshu-doclib/src/client/drive/source.ts`
- Workspace paths, digest naming and skipping in `packages/experimental/yuanshu-doclib/src/client/drive/sync.ts`
- Sync status in `packages/experimental/yuanshu-doclib/src/client/drive/use-output-sync.ts`
- Entry display in `packages/experimental/yuanshu-doclib/src/client/drive/DrivePanel.tsx`
- Proxy forwarding in `packages/experimental/yuanshu-doclib/src/doclib-proxy.ts` and `packages/experimental/yuanshu-doclib/src/index.ts`
- Chat delivery in `packages/experimental/yuanshu-platform-core/src/presented-drive-sync.ts`
- Workspace `swagger/openapi.json` definitions for `DriveListing`, `DriveEntry`, `DriveUploadForm` and `DriveRawListing`

This guide uses workbench source, API definitions and observed symptoms. The cause remains unconfirmed without backend records, upload logs and RustFS keys.
