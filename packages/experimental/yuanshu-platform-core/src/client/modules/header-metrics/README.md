# Financial metrics in the workbench header

English | [中文](README.zh.md)

The horizontally scrollable header shows authorized project totals followed by briefing metrics for accessible roles. Each group refreshes independently and shows only names and values.

| Metric | Calculation | Source |
|---|---|---|
| Active projects | Count accessible projects with `status=active` | Project list |
| Completed projects | Count `status=completed`. The closing stage `stage=closure` alone does not qualify. | Project list |
| Total budget | Sum `budget_total` across accessible projects | Project financial summaries |
| Contract amount | Sum `contract_amount` | Project financial summaries |
| Actual cost | Sum `actual_cost` | Project financial summaries |
| Gross profit | Sum `gross_margin` | Project financial summaries |
| Gross margin ratio | Total gross profit divided by total contract amount, blank when the denominator is zero | Project financial summaries |
| Payments | Sum `paid_total` | Project financial summaries |
| Net cash flow | Blank until both incoming and outgoing amounts can be verified | Pending integration |

The client reads every project page. Missing status leaves both counts blank. Missing financial fields or failed requests leave the affected totals blank instead of treating missing amounts as zero. Figures describe **accessible projects**. Company-wide cash flow and net profit margin require official financial APIs and definitions.
