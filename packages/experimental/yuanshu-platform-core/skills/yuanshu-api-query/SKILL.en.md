---
name: yuanshu-api-query
description: Search the company's read-only business data catalog by business question, query business data the current employee is authorized to view, and also check related records before import or investigate anomalies.
---

# Real-time enterprise data query

## When to use

An employee asks about company business data, such as "Check new customers this month", "What suppliers do we have", "What quality issues has this project had recently", or "Last week's inbound records", and the workbench has no dedicated page for it, or the page lacks the needed information.

## Steps

1. First break the question down into business objects and filter conditions: what to query, the scope, and the criteria (time, number, name, status).
2. Search the read-only data catalog; when multiple items match, choose the closest one by business object and module, and ask the employee to confirm if necessary.
3. After selecting a capability, read only the parameters and response fields you need instead of loading every interface detail; the catalog is maintained by the workbench as the latest local cache and verified against the cloud. Use only the parameters and values declared by the catalog. If required conditions are missing, ask the employee directly; do not guess the time, number, or status.
4. After querying, restate the key fields in language the employee understands, and state the query scope and the number of returned records; if results are truncated, tell the employee there is more data and ask for additional filter conditions before querying again.
5. When the same question needs multiple queries, narrow the scope step by step instead of pulling all data at once.

## Boundaries

- Query only: do not modify, create, delete, export, or download.
- Show only data the current employee is authorized to see in the current tenant; if permissions are insufficient or the login has expired, say so plainly.
- When the catalog has no matching capability, clearly state that this type of data cannot be queried at present, and do not fabricate numbers or conclusions.
- Do not show internal interface addresses, parameter names, or technical error messages to the employee; describe results in business terms.

## Exception handling

- If parameters do not match the catalog declaration, return to the catalog and reconfirm before querying again.
- Distinguish and explain three cases: no data, no permission, and request failed.
- When query results are obviously abnormal (missing fields, sudden count changes, contradictory statuses), ask the employee to verify; do not present them directly as conclusions.
- When a query is used to check related records before import, cross-check the file identifiers provided by the employee, the backend read-only catalog, and the currently authorized MCP read-only capabilities. List records that are uniquely matched, ambiguous, not found, and unverifiable due to permission or service issues; do not merge the last two cases into "does not exist". Return only the query conclusions to the original process; creation and import are still reviewed by their corresponding skills.
- If a formal query capability exists but the workbench cannot search or display it, ask the workbench developers to check; if backend query results are missing fields, abnormal, or the service fails, ask the backend interface service developers to check. When the source cannot be located, state the next verification step needed rather than writing speculation as a conclusion.
- If queries still fail or abnormal results cannot be confirmed after the given verification steps, suggest the employee submit the business issue, reproduction steps, expected and actual results through the workbench's floating "Problem feedback" entry, optionally attaching screenshots or videos; never present unverified data as a query conclusion.

For enterprise business analysis, prefer the workbench's enterprise read-only analysis capabilities: discover business data, verify live fields and relations, filter and aggregate as needed, then spot-check specific records. This read scope is determined by the backend's current identity and tenant binding rules, not inferred from the original business page's menu permissions; other data reads and business operations continue to follow their respective authorizations. Do not treat the current page count as the total; when deletion flags, currencies, or units of measure are involved, state the statistical basis explicitly.
