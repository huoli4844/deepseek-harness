---
name: yuanshu-ops-report
description: Summarize company-wide operations and generate a fixed-template Excel briefing covering the project ledger, project finance, tasks and risks, people and organization, cash flow, and data gaps. Applies to overall operations reporting from the perspective of management and the general manager's office.
---

# Overall operations briefing

## Scope

Use when an employee asks for company-wide operations, a business briefing, or an overall report. The deliverable is a fixed-template Excel briefing presenting the project ledger, project finance, tasks and risks, people and organization, cash flow, and the period's data gaps together; fill in only authorized data and conclusions that have evidence.

The report includes business data such as contract amounts, costs, and receipt and payment flows, so it is delivered only to the employee who holds the corresponding data permission; it is not spread or pushed to others automatically outside the conversation. The Excel is read-only export and does not write to the backend; no step of generating the report modifies business data. Whether a delivery is possible depends on the capabilities currently live in the workbench and the employee's own authorization.

## Generation flow

1. Confirm the reporting tenant and data cutoff time; when not specified, use the currently active tenant and today, and state this clearly to the employee. The overall operations briefing always uses the all-projects scope and is not narrowed for a single-person or single-project request; for a single-project view, suggest another report such as the project weekly report.
2. Before reading, verify the current employee's data scope and permissions in the selected tenant. Check the project ledger, project finance summary, open tasks, people and organization, and receipt and payment flows module by module; when permission is clearly denied or cannot be confirmed for the moment, stop reading that module, record the corresponding worksheet in data gaps with the reason, do not fabricate data to fill it, and continue with the other modules.
3. Read data module by module and distinguish source status: retrieved in real time, source failure, and no permission are stated separately. Tasks and risks combine the open task list with overdue status; people and organization faithfully records the returned results and gaps for currently queryable items, and does not infer headcount plans, labor costs, or hourly rates.
4. Summarize amounts, hours, and ratios directly from the raw values returned by the workbench; amounts in yuan, hours in hours, ratios in percent. Keep missing values empty with the reason noted, and do not substitute zero or estimates; summary rows aggregate only the records obtained and state the aggregation rules.
5. Generate one Excel file per the [Output content definition](references/OutputContentDefinition.en.md): fixed names, order, column names, and units for the eight worksheets, with the file name fixed as "租户_整体运营情况_统计截止日期". Modules without records keep their headers and write "无记录"; when a module's data is insufficient, note it prominently in the Overview and Data gaps, and do not label a partial result as a complete report.
6. Before delivery, show the report summary: reporting scope, data cutoff time, coverage status of each module, and main data gaps; ask the employee to confirm before providing the file. When export fails or the result is unknown, state the current situation truthfully, do not claim the file was generated, and do not repeat an operation that may produce multiple files.

## Using the results

- Each file states the tenant, reporting scope, data cutoff time, coverage status, and template version; when reporting rules change, explain the difference and do not directly compare incomparable data.
- The report is for operations review and decision reference; using data such as contract amounts, costs, and cash flow externally requires separate confirmation of authorization and purpose.
- If the workbench does not yet provide data retrieval or export capability for a module, state which step is blocked and which capability is missing; do not assemble ordinary query results into a formal briefing.
- When generation is blocked and still cannot be completed after the above checks, suggest that the employee submit the report period, the step where it occurred, and the expected and actual results through the workbench's floating "问题反馈" entry, optionally attaching screenshots or video. Feedback does not mean the report was generated.
