# Personal page data cards

English | [中文](README.zh.md)

Host drafts and persisted client settings share validation in `business-forms/personal-page-widget.ts`. The Host generates missing card IDs. Invalid types, duplicate IDs, unsupported paths and excess cards produce errors before draft creation. No card is silently removed.

Read-only Host queries preserve user permissions and tenant isolation. Counts use backend totals. Other statistics, charts and details require all pages, up to 10,000 records. Missing exact totals, incomplete pagination, duplicate records and changing totals produce errors instead of partial statistics.

Bar charts count by `groupBy` and support legacy `columns` containing a single text field. Numeric measures preserve row comparisons. Empty categories use “未填写”. Values without official Chinese labels remain unchanged. `ChartView` provides tooltips. Narrow the query if categories exceed the limit.

Statistics and detail tables each occupy a full preview row. Charts sit side by side. The editor scrolls vertically, and tables scroll horizontally and sort all rows before pagination. Publish stays outside the scroll area. Wait for saving before closing. Failures preserve the content.
