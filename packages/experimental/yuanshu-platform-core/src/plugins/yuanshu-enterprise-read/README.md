# Enterprise read-only analysis

English | [中文](README.zh.md)

The eight `deepseek-harness` analysis operations reuse the employee bearer token and tenant binding. The Host allows seven exact GET templates and one `business-data/query` POST. Callers cannot override methods, paths, SQL, headers or identity. The backend verifies authentication, membership and tenant database binding independently of menu permissions. Access failures and outages never trigger a fallback to the old business API.

`yuanshu_business_data` supports `tables`, `describe`, `query` and `dictionaries`. Search the catalog by keyword, page through schemas and dictionaries by offset, and compare `content_hash` across pages. Each query checks fields, filters, ordering and aggregates against the current schema. Requests are limited to 128 KiB. Pages default to 200 rows with a maximum of 1,000. Follow `has_more` and `next_offset`. Inconsistent pages fail explicitly. Responses exceeding the model budget cannot count as complete JSON. The Host does not cache business results.

Money, decimals and integers beyond the JavaScript safe range retain their original text. Prefer backend aggregates. Pages do not share a snapshot, so exports cannot guarantee consistency. Queries include soft-deleted records by default. Apply explicit filters based on the current schema. Keep currencies, units and tax treatments separate. Match composite foreign keys by constraint name and all columns. A shared project alone cannot establish a row-level link.

`FlowGuideSource` reuses these operations. The graph proxy uses the new prefix. Nodes supply analysis table references even when `capabilities` is empty. Use the general query for analysis. Explicit `evidence` GET calls retain their existing permissions. These read permissions do not cover writes, reports, synchronization or agent publication.

MCP discovery and execution reuse authorized connections. `capability-catalog/business-result.ts` distinguishes RPC errors, `isError`, `outcome`, HTTP status and `body.code`. Unknown and oversized results are incomplete.

Dashboards and personal cards continue to use declared GET requests. The read catalog and proxy recognize the new GET operations. Structured POST analysis uses the dedicated tool. Personal cards need explicit support for structured queries before they can use them. GET parameters cannot carry request bodies.
