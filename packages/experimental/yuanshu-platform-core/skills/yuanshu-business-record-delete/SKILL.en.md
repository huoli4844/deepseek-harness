---
name: yuanshu-business-record-delete
description: Delete specified records from the same business table, one at a time or in batch. Verify the unique targets and impact scope, and execute only after the employee confirms separately.
---

# Delete business record

Used when an employee explicitly asks to delete existing business records. Deletion may affect related data and follow-up processes; when the workbench has no formal delete capability, explain the gap and stop, and do not substitute hiding, clearing fields, or other actions for deletion.

1. Confirm the business object and the records to delete. When the target is ambiguous, ask the employee for identifiable information; do not delete in batch from a vague description.
2. First have the workbench check the current employee's delete permission and data scope in the selected tenant, then search for records. If finding records also requires read permission, verify each separately. Stop when permission is denied or unverifiable, without displaying or deleting records.
3. When there is exactly one verified record to delete, open the single-record confirmation window directly, showing identifying record information, current status, and the verified deletion impact. When related impact cannot be determined, mark the risk as unknown in the confirmation interface for the employee to judge; stop when no record is found, multiple records match, or the record status does not allow deletion. Do not treat "only the delete action was found" as executable.
4. Clearly state in the workbench's separate confirmation interface the object to delete and the impact, and ask the employee to verify again. Only when the employee clicks the "Confirm delete" button for the specific records selected this time, and the workbench reports the confirmation operation complete, is execution authorized; text replies such as "OK" or "Confirm" in chat cannot replace the button click. Do not call the delete action before the button click, and do not carry over prior consent for other records. Cancellation or timeout ends the handling without executing deletion.
5. After "Confirm delete" is clicked, the workbench re-checks permission, target records, and status, then executes deletion; wait for an explicit result and avoid duplicate submissions. Tell the employee it is complete only after the workbench confirms deletion succeeded.
6. When the backend rejects or records have changed, explain the current state and re-verify before asking the employee to confirm again. When the result is unknown, check record status and task results first; if it cannot be confirmed whether deletion occurred, say so plainly and do not retry blindly.

When deletion still cannot be completed safely after verifying the current state, explain the blocker and the suggested handler, and suggest the employee submit reproduction steps, expected and actual results through the workbench's floating "Problem feedback" entry, optionally attaching screenshots or videos; feedback does not mean the records were deleted.

For batch deletion, first query records in the same business scope by the conditions given by the employee, and verify pagination and counts. Open the workbench selection interface, which by default selects all deletable records in this query result; the employee may deselect some or all. Proceed in order only after the employee clicks the confirm-delete button showing the selected count. Show receipts one by one, pause on failure, distinguish deleted, failed or pending verification, and unexecuted records, and do not resubmit deleted records.

When the employee asks to export first and then select from a table to delete projects, open the project deletion review window by the query conditions. Ask the employee to click "Export project list", keep only the project rows to delete in Excel, save, then return to the same window and click "Select deletion list". Verify the match count and deletion impact, then click confirm.

When the employee provides an Excel deletion list, extract project codes from the selected worksheet, skip headers and blank rows, and check duplicates. Use the list to locate projects to delete. Ask the employee to verify unrecognizable codes; do not enter the create-import flow. Preview each project and its related records, listing projects blocked from deletion by the backend and resources retained. Have the employee check and confirm in the same review window; when the preview expires, re-verify the impact scope.
