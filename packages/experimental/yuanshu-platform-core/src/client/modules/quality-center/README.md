# Quality center

English | [中文](README.zh.md)

Quality managers see authorized records for the active tenant in a flat, read-only dashboard without a repeated page title. The menu is prioritized for quality and assurance roles. Backend permissions still apply. The dashboard cannot issue inspection decisions, approve dispositions or release goods.

## Layout

- Four centered statistics show inspection records, inspected quantity, defective quantity and quality exceptions across complete authorized collections.
- Choose six Beijing calendar months or the current year for the two trends and their details. Distributions and attention items retain their full scope.
- Charts show inspection conclusions, disposition quantities, exception categories and defect severity. Hover for dates or categories and values.
- Arrival and inspection links use `arrival_id` and `inspection_id`. Independent totals cannot establish funnel conversion.
- Completion measures inspection records only. An empty set has no rate. Unknown states do not count as unfinished.
- Attention items cover open exceptions, exceptions due within seven days, overdue exceptions and overdue nonconformance orders. CAPA, concession batches and overdue tasks lack query support.
- Charts and available attention items open read-only details from the complete result. Sort before pagination, resize columns, scroll horizontally and hover for full values. Single-line centered headers and totals precede pagination. Rows contain no write controls.

Statistics and period controls stay fixed while charts scroll. Narrow layouts stack existing components. The menu reuses controlled chart views without producing A2UI messages.

## Data and completeness

The same-origin `/yuanshu-workbench/data-query` proxy reads cloud GET collections using the live catalog and current employee and tenant authorization.

| Path under `/api/v1/apps/shaoshi/` | Fields and use |
| --- | --- |
| `inspections` | `id/code/created_at/status/conclusion/arrival_id/inspected_qty/defective_qty` for counts, quantities, trends, conclusions, completion and links |
| `ncm-orders` | `id/status/severity/deadline/disposition/disposition_qty/defective_qty/items` for dispositions, severity and deadlines |
| `quality-exceptions` | `id/title/category/status/deadline/inspection_id` for distribution, follow-up and links |
| `arrivals` | `id` to verify arrival references |

Read 50 records per page up to 200 pages. Missing or changing totals, duplicate pages without progress and exceeded limits suppress incomplete summaries. Sources fail independently. Denied access is distinct from an empty result. Reads stay bound to one employee and tenant. Procurement shares collection loading and validation with the same authorization checks.

Business dates retain their values. Zoned timestamps convert to Beijing time. Unzoned times remain unresolved. Missing quantities stay blank. Disposition details take precedence over headers. Deduplicate multiple dispositions by table and primary key for drill-down. Suppress ratios when disposition quantity exceeds defective quantity. Undeclared units remain unspecified without conversion.

Only recognized complete and in-progress states contribute to status statistics. Unknown states suspend affected ratios and risks. Display labels do not define valid form values. The backend must provide official enumerations and complete response schemas. The dashboard adds no stored fields, states or defaults.

## Missing integrations and verification

Cloud Swagger has no identified query endpoints for inspection requests, separate inspection tasks, CAPA or quality batches. Database table names alone cannot establish access. See `swagger/质量中心统计接入与接口缺口.md` in the workspace.

Unit coverage includes quantities, zeros, missing values, year boundaries, Beijing dates, dispositions and links. Data tests exercise pagination, truncation, denial, cancellation and identity changes. Rendering covers menus, degraded sources, periods, sorting and pagination. Temporary browser data stays outside production. Swagger was available, but the integration file did not identify a unique tenant for live employee record sampling.
