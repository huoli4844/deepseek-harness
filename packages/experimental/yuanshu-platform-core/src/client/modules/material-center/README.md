# Materials center

English | [中文](README.zh.md)

This read-only dashboard for materials and warehouse managers sits alongside material records. The current tenant and employee permissions determine the data. It cannot submit receipts, issues, withdrawals, transfers or counts.

## Layout

The period selector sits beside six centered statistics and wraps as needed. Entering the page loads data automatically. There is no manual refresh button. The cards count material records, distinct materials with positive stock entries, ledger entries, warehouses in the ledger, arrivals and stock checks.

The chart area scrolls independently. The last six months or current year selection affects only arrival trends. Other distributions and quantities cover all accessible records.

- Arrivals count records by business arrival month. They do not measure quantities received into stock.
- Arrival and inventory quantities have separate cards by unit. Different units are never combined, ranked or converted automatically.
- Type, criticality and category counts use material records. Authorized category names replace codes where available.
- Warehouse distribution counts ledger entries, independent of warehouse count, units and capacity.
- Stock check status retains unrecognized values.
- Horizontal category and warehouse charts scroll through every group. Donut charts have one vertical legend with names, counts and shares. Theme colors, hover and keyboard focus expose values. Selecting a group opens details.

A two-column attention area collapses to one column when needed. It highlights recorded materials below safety stock, negative entries, missing categories or units, absent positive thresholds and overdue counts. Valuation, turnover, age and outbound tracking remain unknown where definitions are missing.

Available statistics and legends open read-only details. Deduplication by source and primary key preserves separate warehouse entries. Sorting precedes pagination. Centered single-line headers, adjustable widths, horizontal scrolling and tooltips expose full values. Totals precede pagination. The quality center shares `SummaryDetails`.

## Data sources and calculations

The client uses only the authorized same-origin `/yuanshu-workbench/data-query` proxy. Cloud Swagger defines lists and fields. Returned values undergo type checks.

| Cloud GET under `/api/v1/apps/shaoshi/` | Use |
| --- | --- |
| `materials` | Records, types, grades, categories, units and safety thresholds |
| `material-categories` | Chinese category names. The unpaginated result must match its total. |
| `inventory` | Ledger rows, materials, warehouses, quantities, units and risks |
| `arrivals` | Arrival records, dates and quantities per unit |
| `stock-checks` | Count orders, planned dates and status |

Four lists read 50 rows per page up to 200 pages. After verifying the first total, each list reads at most two pages concurrently. Complete sources appear independently. Changing or missing totals, repeated pages without progress, excess rows or an incomplete read at the limit suppress partial totals. Categories accept no undeclared pagination parameters. Truncated results fall back to material category codes. Cancellation and identity changes discard pending responses.

Inventory uses `quantity` only. Availability, reservations and suggested prices cannot establish stock or cost. Units must agree between a record and its uniquely matching material when both are present. Conflicts or two absent units suspend totals by unit.

Safety warnings compare visible stock summed across warehouses per material against its positive threshold. Missing units, conflicting units, unmatched materials or missing quantities suppress partial warnings. Materials without ledger entries do not acquire zero stock. Warnings describe visible records and cannot establish company shortages or recommend purchases. Zero thresholds indicate a configuration issue.

Overdue counts require interpretable dates and states. Business dates stay unchanged, zoned timestamps convert to Beijing time and unzoned timestamps remain unresolved. Unknown statuses remain unclassified. Logs retain diagnostics without exposing raw errors or addresses in the interface.

## Missing definitions and verification

Inventory, arrivals and stock checks lack complete `items` response schemas. The backend must define fields, units, states, measurements, dates, costs, movements, opening and closing balances and stock age. `operational-flows/{flow}/schema` declares `warehouse` without enough resource identifiers or response details to infer outbound calls. Purchase `requisitions` cannot represent material withdrawals.

Cloud Swagger was available. Coverage includes pagination, truncated categories, denied access, cancellation, identity changes, separate units, multiple warehouses, negative and zero quantities, missing data, dates, details and menus. Temporary browser fixtures verify layout and interaction only. Live inventory sampling under an authenticated employee remains pending. See `swagger/物资中心统计接入与接口缺口.md` in the workspace.
