# Output content definition for the overall operations Excel

Version: business draft 1.0, calculation rules pending confirmation by management. The deliverable is one Excel file with eight fixed worksheets. Text conclusions may vary with the facts of the period, but worksheet names, order, and column structure must not be added to or removed from on the fly.

## Fixed structure

Within the same template version, the following worksheet names, order, column names, and units are fixed. Worksheets without records within the applicable scope write "无记录"; when a module has no permission or its source fails, the whole worksheet states the reason and is not conflated with "无记录". When overall or required module data is insufficient, note it prominently in the Overview and Data gaps, and do not label a partial result as a complete report.

| Order | Worksheet | Fixed content and column names | Unit or notes |
| --- | --- | --- | --- |
| 1 | Overview | Report title, tenant, reporting scope, data cutoff time, key conclusions, main risks, and data gap summary | Text conclusions are based only on data obtained in this file; unavailable modules are noted prominently at the top. |
| 2 | Project ledger | Project code, project name, type, stage, status, priority, project manager, start date, planned end date, progress | One row per project for all projects; dates displayed in Beijing time; progress in percent. |
| 3 | Project finance | Project, contract amount, budget amount, committed amount, incurred cost, of which labor, labor hours, forecast total, invoiced amount | Amounts in yuan, hours in hours, ratios in percent; raw values are taken directly without converting rules; projects without permission or data keep empty values with a note. |
| 4 | Tasks and risks | Task number, task name, parent project, planned end, priority, status, overdue, notes | One row per open task; overdue status compares the planned end date with the statistical cutoff time. |
| 5 | People and organization | Query item, number of records returned, status, notes | Faithfully records currently queryable items; failed or unauthorized queries write status and notes, and do not infer headcount plans or labor costs. |
| 6 | Cash flow | Sequence number, date, type, document number, amount, direction, status, related project, notes | Amounts in yuan; only visible flows are listed; when the module has no permission, the whole worksheet explains and is recorded in Data gaps. |
| 7 | Data gaps | Priority, issue, type, impact, recommended action | Ordered by priority; covers permission gaps, source failures, and rule limitations, with executable recommended actions. |
| 8 | Data notes | Item, notes, remarks | Always records the statistical cutoff time, data source status of each module, aggregation rules, and template version. |

## Every file must state

- Tenant, reporting scope, data cutoff time, coverage status of each module, and template version.
- Within worksheets, amounts in yuan, hours in hours, ratios in percent; dates and times displayed in Beijing time.
- The file name is fixed as "租户_整体运营情况_统计截止日期", where the date is the data cutoff date.

## Fixed calculation rules

| Result | Calculation source |
| --- | --- |
| Overdue | The planned end date is earlier than the statistical cutoff time and the task is not complete. |
| Summary rows | Aggregate only the records obtained; modules missing records do not participate in the summary and are explained in the Data gaps worksheet. |
| Missing values | Keep empty values and state the reason in the corresponding worksheet; do not substitute zero or estimated values. |
| Ratios | Take backend raw values directly for display; do not change rules or convert on the fly in the conversation. |
