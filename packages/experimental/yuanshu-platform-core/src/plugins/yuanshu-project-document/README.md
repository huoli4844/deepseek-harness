# Project document generation

English | [中文](README.zh.md)

Employees prepare plans, implementation proposals and acceptance reports from company templates. The skill describes the workflow. This module handles templates, authorized requests, cached tasks, restricted A2UI views and employee actions.

## Scope

DOCX templates support `{{字段名称}}` placeholders across Word runs, body and table paragraphs, headers, footers, footnotes and endnotes. Identical names share one value. The package retains styles and requires all placeholders before generation. The fields belong to the template and do not add database columns. Repeated rows, automatic inference without markers, Excel, PowerPoint and standalone PDF export are unsupported. The reader rejects automatic fields, macros, embedded objects and external relationships.

## Execution and permissions

The Host must verify the employee, tenant and effective permissions. The project list uses the work record service. Details come from `GET /api/v1/apps/shaoshi/projects/{code}`. Knowledge base requests carry the employee bearer token and active tenant. Each cloud request checks resource access separately from menu permissions.

Reads use `GET /api/v1/apps/deepseek-harness/knowledge-bases/collections`, `GET /api/v1/apps/deepseek-harness/knowledge-bases/documents`, `GET /api/v1/apps/deepseek-harness/knowledge-bases/documents/{id}` and `GET /api/v1/apps/deepseek-harness/files/{id}/preview`. After confirmation, `POST /api/v1/files/upload` returns the file ID for `POST /api/v1/knowledge-bases/documents/ingest`. The Host accepts no model-supplied URL and opens no database connection.

Model tools can query, prepare local drafts and read results. Employees generate, download, upload and close through the same-origin `/yuanshu-workbench/project-document` routes. Native and embedded chat share one view. The client validates the Host component catalog and renders the shared business dialog with platform controls. It never runs model-supplied components, styles or actions.

## Local cache and recovery

Tasks live under `yuanshu-workbench/project-documents/` in the Harness home, isolated by tenant and employee ID. Directories use mode 0700 and files 0600. No credentials are stored. Atomic replacement preserves drafts, template snapshots, output files and receipts across restarts. Opening a session restores open tasks. The same account can recover failed or uncertain tasks in another chat and request closed tasks by ID. Treat cached company documents as local enterprise data.

The Host saves `uploading` before transfer and persists the returned file ID before ingestion. An explicit 4xx rejection allows retry. Network interruption, 5xx responses, missing receipts and restarts during upload produce `uncertain`. Verify cloud records manually before retrying. There is no automatic resolution. Limits are 8 MiB compressed, 32 MiB expanded, 100 fields and 20 open tasks.

## Verification

- Choose an authorized project and DOCX template, check prefilled values, edit, generate, preview, save locally and upload. Close only after the success receipt appears.
- Unverified permissions, inaccessible projects, missing placeholders and template version changes prevent generation.
- A rejected ingestion retains the file ID for retry without another upload. An uncertain outcome blocks writes. The cached file remains available to view or save after restart.
