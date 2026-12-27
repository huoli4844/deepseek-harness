# Business flow guidance

English | [中文](README.zh.md)

The Host uses authorized REST calls to read the process catalog, published graphs, node details and document context. Skills describe the procedure. The Host handles identity and API access. The model calls `yuanshu_flow_guide` on demand. Every candidate still requires the original business checks.

Only confirmed create and edit receipts from general conversation forms trigger guidance. Simulations, failures, uncertain outcomes and deletions do not advance the flow. The Host saves success before requesting read-only guidance, so a guidance failure cannot change the outcome. The account-bound session stores the selected flow. Resuming rechecks backend facts without storing tokens or reusing stale state.

Automatic matching requires the exact method and path declared by a node. Names can narrow a read-only search. Multiple flows or tables, receipts without an `id` and missing matches require review. Exceeding a catalog request or response size limit yields an unknown result. A partial lookup cannot establish absence.

A Host message in the same session asks the model to explain the result. Suggestions cover queries or review. A subsequent operation requires an explicit employee request, renewed authorization and human confirmation in A2UI. Dedicated pages, batch imports and approvals can publish `success-events` only after real success. They do not yet publish these events. The model cannot produce a success receipt.

Checks use the graph, Swagger and authorized MCP connections. `node` reports GET parameters and read access. `evidence` accepts only a published GET linked to that node, uses declared parameters and returns the observation time. It accepts no arbitrary URLs, tokens or headers. MCP discovery and reads reuse authorized connections. Unknown context does not block regular queries. Report missing rules and unavailable evidence without testing a write.

The model distinguishes supporting evidence, blocking facts and unresolved conditions. The backend checks eligibility on each write. Incomplete pages or uncertain truncation cannot establish uniqueness or totals. Business mappings come from the live catalog and graph.

The analysis protocol uses `yuanshu_business_data` for tables, current schemas, aggregates and dictionaries. The eight analysis operations do not require legacy menu permissions. Existing `evidence` GET requests retain their original permissions. Node analysis table references remain usable when `capabilities` is empty.
