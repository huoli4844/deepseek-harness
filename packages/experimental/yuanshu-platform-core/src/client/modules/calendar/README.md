# Personal calendar

English | [中文](README.zh.md)

The calendar menu and role overview share the Host `/yuanshu-workbench/personal` proxy for `/api/v1/personal/calendars` and `/api/v1/personal/calendar-events`. The cloud Swagger checked on December 7, 2026 matched the local snapshot for four paths and eight operations.

Choose a calendar, title, all-day or timed event, start, end, location and description. Timed events use explicit +08:00 input and display Beijing time. All-day events retain their business dates. Employees can edit events and delete them after additional confirmation. The client preserves backend status and recurrence values without offering invented states, demo tasks or inferred occurrences.

The editor closes only after HTTP and business confirmation. Failures preserve input. An uncertain network or server outcome pauses retries pending verification. A failed refresh after success is distinct from a failed save. Responses from an earlier account, tenant or unmounted page are discarded.

Earlier `workbench-calendar-items` entries may lack account and tenant ownership. The client warns about the cache and leaves it untouched without automatic display, upload or deletion.

## Backend details still needed

- Allowed values, Chinese labels and the default for `calendarEventRequest.status`. Swagger declares only a string.
- The format and expansion of `recurrence_rule` and the bounds of start and end queries.
- Whether all-day `end_date` is inclusive and how date input maps to the declared date-time type.
- The create and update result record or identifier, currently missing from the data schema, and how to recover a result or use an idempotency key.
- Permission codes or explicit personal ownership rules for listing and creating events. Swagger omits those extensions. The backend authorizes each operation.

The client sends all-day dates as midnight at +08:00 under the date-time schema and does not expand multi-day or recurring instances. Real-account reads and writes, cloud parsing and desktop screenshots remain unverified.
