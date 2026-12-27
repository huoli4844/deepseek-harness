# Local capability catalog

English | [中文](README.zh.md)

The Host stores capability definitions in `$DSH_HOME/yuanshu-workbench/capabilities.sqlite`. The catalog uses `~/.dsh` when DSH_HOME is unset. It never accesses the cloud business database and stores no tokens, role grants or business records. The SQLite file uses mode 0600 and new directories use 0700. Unloading closes the connection.

## Schema (user_version=1)

`schema.ts` owns migration. SQLite lacks PostgreSQL COMMENT ON support, so this table defines the fields.

| Table | Field | Meaning |
| --- | --- | --- |
| catalog_sources | source_key | Primary key. REST uses the configured service address. MCP combines address, server name, tenant and employee. Neither includes tokens. |
| catalog_sources | checked_at | Unix milliseconds of the last successful check, independent of backend publication time |
| catalog_sources | etag / last_modified | Conditional request validators, NULL when absent |
| catalog_sources | document_json | Current OpenAPI text with resolvable references. MCP stores JSON null here and separate definitions per tool. |
| catalog_capabilities | source_key / capability_key | Composite key linking the source to an HTTP method and path or an MCP tool name |
| catalog_capabilities | kind | Required rest or mcp discriminator without a default |
| catalog_capabilities | name | Tool name or operationId, empty for an unnamed operation |
| catalog_capabilities | method / path | HTTP method and path template, empty for MCP |
| catalog_capabilities | summary / tag | Original description and first module tag, empty when missing |
| catalog_capabilities | permission | Published permission mapping. NULL cannot grant execution. |
| catalog_capabilities | search_text | Normalized name, method, path, summary and tag for parameterized SQL searches |
| catalog_capabilities | detail_json | Original definition fetched only after selection |

Indexes pair the source with method, name or path. Chinese searches filter adjacent character pairs and keywords in SQL before applying the read-only API ranking. Parameterized LIKE works locally without a vector model, network search or segmentation service.

## Updates and consistency

- Login refreshes asynchronously. Concurrent Swagger requests share one Host operation. A restart may reuse a snapshot under five minutes old. Login still checks the cloud.
- Swagger uses If-None-Match or Last-Modified when no ETag is available. A 304 only updates the check time. A valid 200 replaces the source snapshot and capabilities in one transaction, removing retired operations. Parsing or write failures preserve the previous state. No historical versions are stored.
- Expiry triggers refresh on next access after five minutes. A failed refresh prevents stale discovery and execution. Without validators the full document must be downloaded.
- MCP discovery stores the authorized connection’s input and output schemas. Search checks session identity against the MCP profile and refreshes an expired connection. Execution still requires authorization. MCP manager owns server list changes.
- Definitions are rebuildable cache entries. Business calls retain current tenant checks, permissions and human confirmation.

## On-demand model access

- `yuanshu_api_search` returns up to 20 summaries, eight by default, including paths, operationId, required parameter names and permission status. `yuanshu_api_describe` pages through the selected GET parameters and responses using next_offset. `yuanshu_api_query` reads business data.
- `business_find_service_operations` pages through summaries. `business_describe_service_operation` supplies fields and constraints. Save confirmation remains mandatory.
- `yuanshu_mcp_search` returns tool summaries by page. `yuanshu_mcp_describe` retrieves input and output definitions by name. Execution uses registered MCP manager tools.
- Initial tool schemas still consume context. Local discovery reduces repeated lookups and redundant results without changing Harness scheduling.

## Verification

Temporary SQLite databases, simulated cloud catalogs and a real Swagger snapshot exercise transactions, removals, cache reuse, conditional requests, identity isolation and output size. No employee credentials are needed for business writes. Details are JSON text fragments. Follow next_offset until complete.

Run `env -u NODE_OPTIONS ./node_modules/.bin/tsx packages/experimental/yuanshu-platform-core/scripts/benchmark-capability-catalog.ts ../swagger/openapi.json` from the repository root. For 2,344 operations and 996 resolvable JSON reads, two in-memory trials indexed in 52–74 ms. Median local search time over 30 queries for “项目” per run was 0.5–0.94 ms. Eight summaries shrank from 3,776 to 1,605 characters, about 57%. This excludes network, disk and model time. Character reduction does not predict total token savings.

The data sync dialog shows connection status and the last check time. Its independent check reads both tables through the active Host connection. Uninitialized and unreadable databases show distinct states. File existence alone cannot establish readiness. The check triggers no cloud refresh and exposes no internal paths or exceptions.
