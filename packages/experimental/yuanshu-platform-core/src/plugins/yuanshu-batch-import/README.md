# Batch data import

English | [中文](README.zh.md)

Employees can register multiple business records from one file. The `yuanshu-batch-import` skill describes the steps. This module reads a copy, displays a restricted A2UI review, creates records one row at a time, supports corrections and caches results. Native and embedded chat share the same entry point.

## Source file protection

The browser file picker uploads only a byte copy. The parser accepts a `Uint8Array` and a display name. It receives no absolute path or file handle and has no disk write or deletion dependency. Mapping columns, switching headers, correcting failures and removing successful rows affect only the Host cache. The original stays in place and untouched. Tests compare the temporary source byte for byte after processing the copy.

## Supported inputs and targets

Choose an XLSX, XLS or UTF-8 CSV file, a worksheet and a header in the first 50 rows. Limits are 2,000 data rows, 100 columns, 8 MiB compressed and 32 MiB expanded for XLSX. Formulas are rejected by default. Employees may explicitly accept saved results. The reader shows the affected cell count and never evaluates formulas. Check that the saved values are current. Formulas without saved results, external references, macros, external links, error cells and numeric identifiers that cannot be read exactly are rejected. Formatted numbers use their displayed value. Text identifiers keep leading zeros. Blank rows are skipped and source row numbers retained. Lost precision in the original cannot be recovered.

For merged XLS and XLSX ranges the copy projects a nonempty upper-left value across the range. Ordinary blanks stay empty. Only rows containing original data enter processing, so projection creates no extra detail rows. Overlapping ranges, out-of-bounds ranges and conflicting cells fail parsing. Shared values alone cannot establish parent and child relationships.

The current Swagger create catalog determines targets. Supported actions require static paths, flat JSON, declared enumerations, permissions and a success identifier. Path parameters, nested objects, attachments and complex related tables are unsupported. The Host sends ordinary create requests sequentially. It does not infer batch semantics or per-row receipts from an undocumented bulk endpoint.

Without a specified target, `business_open_batch_import` opens a read-only analysis draft. The Host compares possible headers in the first 15 rows with published actions authorized for the employee. Two matching fields are required for a candidate. The review lists missing required fields and references to verify. Matches cannot establish meaning, record existence or import order. Only selected candidates become steps. An analysis draft cannot submit records.

The model may also list up to eight create targets. The Host verifies each action and permission before creating steps for one file. Each A2UI tab retains its worksheet, header, mappings, edits, validation and receipts. Changing tabs or moving steps submits nothing. Confirm each step separately. Failed, unresolved or unsent rows block later steps. Existing single-target tasks remain readable.

Employees choose the order. The Host neither infers dependencies nor copies receipts into later reference fields. Tabs include all nonempty rows by default. Include or exclude individual rows, or choose an identifier column to take the first row per group. Missing identifiers block submission until reviewed or excluded. Excluded rows remain visible in previews and counts but skip validation and sending. Historical payments cannot use the payment request operation. `contractPayload` lacks the ledger contract number. A complete procurement ledger import across contracts, payments and invoices requires formal object definitions, number and reference fields, unique keys, permissions, receipts and support for mapping returned identifiers.

## Capabilities and permissions

`createSwaggerLookup` refreshes the catalog on login and caches it for five minutes. Import does not continuously query MCP. Chat can read the worksheet summary from `business_batch_import_analyze` and use authorized MCP and backend reads to verify references. Preflight does not automatically query related records. Opening a task and sending each row require current employee and tenant identity, explicit permission and a complete API declaration. The integration preview cannot bypass these checks. The backend checks each request against the employee bearer token and active tenant. The validated catalog supplies POST addresses. Browsers and models cannot supply arbitrary targets.

`business_open_batch_import` opens file selection and mapping. `business_batch_import_analyze` lists structure and authorized candidates. `business_batch_import_inspect` returns bounded examples and fields. `business_batch_import_suggest_mapping` proposes mappings and updates the revision only before any rows have been sent. `business_batch_import_status` reports actual counts and supports recovery of the employee’s cached tasks. Model tools cannot confirm execution.

The same-origin `/yuanshu-workbench/batch-import` routes support GET pending and POST file, update, submit, cancel and dismiss. Writes check origin, Host authentication, session ownership and the task account. Confirmation binds the current revision and revalidates all rows. The interface polls asynchronous progress. Cancellation stops future requests and waits for in-flight receipts. Completed writes remain effective.

## Mapping and receipts

The client validates a versioned `ImportTable` template before rendering platform controls in a dialog. The first row shows target names and the second offers source column selectors. Mapping updates the preview immediately. Sorting precedes pagination. The table has up to ten page links, a fixed action column, single-line headers, resizable columns and full-value tooltips. Employees can correct a failed row in the same dialog.

Initial suggestions use unambiguous names and common synonyms. The model may propose missing mappings from the copy. Employees resolve ambiguities and review manual assignments. Automatic mapping never assigns one source to multiple fields. Validation covers every pending row. Enumerations display Chinese labels and submit original values. Identical complete requests within one file block submission. Without declared duplicate keys, the review explains that the backend checks existing records. The Host never overwrites them or converts a create to an update. Safe errors are grouped above the table by cause and source row.

In a supplier trial, mapping descriptive labels such as manufacturer, trader, service provider and distributor directly to `supplier_type` caused dictionary validation failures on all 60 rows. The rejection only establishes that the submitted values failed validation in this tenant. Swagger currently declares a string without allowed values or label mappings. Check the values, status and visibility of `ss_supplier_type` entries. The backend must publish available options for employee review. Remapping can reset failed rows. Existing supplier codes still face backend uniqueness checks and cannot be overwritten automatically.

The skill specifies recovery for missing dictionary entries. Read the tenant’s types, entries and permissions, prefer an existing value, and request a separate A2UI confirmation for any new entry. After success, reread the dictionary, validate the copy and obtain a separate import confirmation. The backend exposes `GET /api/v1/dict-types`, `GET /api/v1/dict-types/{id}/items`, `POST /api/v1/dict-types` and `POST /api/v1/dict-items`. Neither POST declares `x-yuanshu-workbench-create`. The supplier field lacks its dictionary code and allowed values. The registry cannot enable these dialogs until the backend publishes actions, permissions, receipts and dictionary associations and the plugin implements them.

Success requires a verified identifier receipt. Successful rows leave the pending view but retain receipts and submitted values. Failed rows retain source numbers, errors and correction controls. Explicit rejections permit manual retry. Network failures, 5xx responses and missing receipts mark the row `uncertain` and stop the run. Do not resend it. Unsent rows may continue after a new confirmation. Check cloud records manually because the Host cannot reconcile uncertain outcomes automatically.

## Cache and tasks

The Harness home stores tasks under `yuanshu-workbench/batch-import/<account digest>/` with directory mode 0700 and file mode 0600. No tokens are stored. Before sending each row the Host atomically saves `sending`, then persists the receipt. A restart converts interrupted sends to `uncertain`. Local reminders for failures and unresolved outcomes contain task IDs and counts. The employee can resume in chat under the original account. The device shares the reminder list, so it omits business names, column values and credentials. Task contents remain isolated by account and require renewed authorization.

The cache leaves the source intact. It contains enterprise data copies and has no automatic cleanup policy. API changes freeze old tasks to prevent replay against different fields.

## Verification

Tests compare original bytes and cover multiple sheets, leading zeros, ambiguous mappings, rejected formulas, duplicates, one confirmation per run, retries without resending successes, cancellation, permission changes, restarts, account isolation and A2UI action validation. Injected responses keep test data out of production. End-to-end enterprise calls and desktop layout require verification in the running environment.
