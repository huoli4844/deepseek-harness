# Materials workbench

English | [中文](README.zh.md)

For materials and warehouse roles, this business application provides a personal workbench, inventory analysis, an inventory ledger, arrivals and acceptance, and stock counts and variances. Pages read real data according to the current employee, tenant and backend permissions, without inventing zero values or statistics.

## Layout

The top bar is a four-tab segmented navigation: Material workbench, Inventory ledger, Arrivals and acceptance, and Stock counts and variances. Switching pages loads data automatically and provides no manual refresh button; narrow windows wrap automatically.

### Material workbench

The default sub-tab is "My workbench", which shows only the current employee's personal materials todos and does not reuse the "Inventory analysis" statistics and chart dashboard:

- Arrival receipt: unreceived arrival records where the current employee is the receiver or arriver.
- Stock count tasks: unfinished stock counts where the current employee is the owner or counter.
- The top overview explains overdue and due-within-seven-days counts under "My pending"; when overdue items exist, "No near-term or overdue items" is no longer shown, and items are grouped into overdue, due within seven days, and pending.
- The left queue supports filtering by All / Arrival receipt / Stock count, with at most ten items per page and pagination; the right side shows fields, write action entries and the materials assistant.

Shared warehouse risks (low stock, negative stock and so on) are not personal todos; the page directs users to "Inventory analysis" or "Inventory ledger" to verify them. When identity or permission loading fails, the page shows an explicit state and does not display personal todos.

The "Inventory analysis" sub-tab independently hosts summary statistics and the inventory dashboard: six top statistics, arrival and inventory quantities separated by unit, material type and criticality distributions, category and warehouse distributions, stock count status, two-column attention items and read-only detail drill-down, without duplicating "My workbench". Attention items explicitly list overdue stock counts judged by Beijing's current date and planned date; read failures, unknown states or missing planned dates show the corresponding unknown state rather than zero. The period selector affects only arrival trends. Inventory valuation, turnover/age and outbound tracking lack complete definitions and remain unknown.

### Inventory ledger

Sub-tabs include "Inventory ledger" and "Material records", both read-only lists with field details, search, status filters, sort-then-paginate and an object-level materials assistant. Material record category names come from the authorized category catalog; unknown or unreadable names keep their codes.

### Arrivals and acceptance

Segmented sub-tabs include "Arrival records" and "Review and settlement".

- Arrival records: the list shows arrival numbers, materials, quantities, batches, purchase orders and inspection status; arrival orders without a recorded receipt time whose status allows it offer "Confirm receipt" when the account has the `shaoshi.business.procurement.deliveries:update` permission. Form fields follow the backend receipt request contract: received quantity (required), warehouse, location and receipt time; after editing, a second confirmation, submission and a success receipt, the dialog closes and data reloads.
- Review and settlement: arrival review and settlement payment request bodies are currently generic JSON requests without fixed fields (GenericJsonRequest), shown as a class-B "Interface/fields pending confirmation (GenericJsonRequest)" note with capability boundaries and pending fields; the page shows no fictitious review or settlement records and provides no review or settlement write buttons.

### Stock counts and variances

Segmented sub-tabs include "Stock counts" and "Variance details".

- Stock counts: the list shows count numbers, warehouses, planned dates, variance item counts and owners; unfinished counts without an actual date offer "Complete count" when the account has the `shaoshi.business.quality.stock-checks:update` permission. Form fields follow the backend count completion contract: actual count date, record count result only, and remarks.
- Variance details: the backend lacks a read-only API and row-level field definitions for stock count detail rows, so a class-C note explains the gap, planned fields and capability boundaries, without showing fictitious variance rows or simulated save/write buttons. The page shows only the `total_items`, `matched_items`, `diff_items` and `diff_rate` fields actually returned on stock count records; missing fields are not filled with zeros, and restricted sources or read failures show the corresponding state.

The materials assistant covers personal workbench details and all read-only ledger details, and questions carry the selected object's field context. The plugin panel connects `onAskAssistant` to the platform `yuanshuAssistant` session service and opens the Q&A overlay with the `material` session role; without an assistant callback the assistant button is disabled with an explanation, and this wiring adds no write APIs or write allowlists.

Write operations are submitted through the host same-origin allowlist proxy `/yuanshu-workbench/business-write`, allowing only explicit paths and POST/PUT methods while checking both live catalog-declared permissions and current employee permissions. The page first shows field editing, then a second-confirmation summary; duplicate actions are disabled during submission, failures keep the dialog and input with a readable error, and success shows a receipt and reloads data. Currently only confirm receipt and complete count are write entries.

## Data sources and calculation boundaries

The client only reads business collections through the authorized same-origin `/yuanshu-workbench/data-query` proxy and reads the current employee and permissions through `/yuanshu-workbench/employee-access`. Lists and fields come from cloud Swagger; returned fields still undergo type checks.

| Cloud GET (prefix `/api/v1/apps/shaoshi/`) | Purpose |
| --- | --- |
| `materials` | Records, types, grades, categories, units and safety stock thresholds |
| `material-categories` | Category codes to Chinese names; no pagination parameters, and a single result must match its total |
| `inventory` | Ledger entries, materials, warehouses, quantities, unit links and risks |
| `arrivals` | Arrival records, business dates, receipt status and quantities by unit |
| `stock-checks` | Stock counts with planned dates, actual dates, status and variance fields |

The four paginated lists read 50 rows per page up to 200 pages; after checking the first-page total, subsequent collections read at most two pages concurrently. Each source appears as soon as it is fully read without waiting for slower sources. Changing totals, duplicate pages without progress, excess rows, missing totals or reaching the read limit all mean an incomplete collection, and partial collection summaries are not shown. Sources degrade independently, reads stay bound to the same employee and tenant, and cancellation or identity changes discard responses.

Inventory quantities use only the actual `quantity` field; unknown available, reserved quantities or suggested prices are not treated as stock or cost. Inventory units prefer the same definition from the record and its uniquely matching material; conflicts or both missing suspend unit summaries. Safety stock warnings apply only to materials already present in the authorized inventory collection; missing units, conflicting units, unmatched material records or missing quantities suppress partial warning counts, and materials without ledger entries do not acquire zero stock. Overdue counts require interpretable planned dates and states; dates-only values stay unchanged, zoned timestamps convert to Beijing time, unzoned timestamps are not guessed, and unknown states are neither completed nor incomplete. The interface does not disclose API addresses or raw diagnostics; errors remain in logs.

## Contract gaps

The `items` of current inventory, arrival and stock count lists lack complete row-level response schemas; inventory cost, inbound/outbound movements, opening/closing snapshots, stock age basis and read-only stock count detail APIs still need backend definition. `operational-flows/{flow}/schema` exists, but warehouse resource identifiers and response structures are undefined, so outbound resources cannot be guessed. Purchase requisitions are not treated as material withdrawals. Arrival review `POST arrivals/{id}/review-receipt` and arrival settlement payment `POST arrivals/{id}/settlement-payment` request bodies remain GenericJsonRequest with fields and state transitions pending confirmation, so the page shows class-B boundaries without write integration. Stock count detail rows (`qwh_stock_check_items`) lack a read-only API and row-level schema, so variance details show class-C boundaries without editing or simulated saving.
