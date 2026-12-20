---
name: yuanshu-business-record-edit
description: Modify an existing business record. Verify the target record and proposed changes, have the employee review and confirm, then save.
---

# Edit business record

Used when an employee explicitly asks to modify an existing business record. Modify only confirmed records and fields; when the workbench has no formal edit capability, explain the missing capability and stop, and do not treat the create form as an edit entry.

1. Confirm the business object, the record to modify, and the proposed changes. When the target is ambiguous, ask the employee for identifiable information; do not select a record by a similar name.
2. First have the workbench check the current employee's edit permission and data scope in the selected tenant, then search for records. If finding records also requires read permission, verify each separately. Stop when permission is denied or unverifiable, without displaying or modifying records.
3. After the workbench finds a unique target, show the employee identifying record information and ask them to confirm. Stop and explain the reason when no record is found, multiple records match, the record is deleted, or it is outside the authorized scope.
4. Prepare changes only using the fields, types, and options currently allowed for editing by the workbench. Show a comparison between original and proposed values, keeping unmentioned fields unchanged; leave uncertain values for the employee to verify instead of guessing. When the workbench lacks field definitions or a formal edit entry, explain the gap and do not submit changes. When the interface has no record version, the host must re-read and compare the original record before submission; without backend conditional-write capability, very brief concurrent changes may still occur, so do not claim atomic version protection.
5. Have the employee check the target record and changes in the workbench review form. Only when the employee explicitly clicks the "Confirm edit/save" button in the form, and the workbench reports the confirmation operation complete, is execution authorized; text replies such as "OK" or "Confirm" in chat cannot replace the button click. Do not call the edit action before the button click. Clicking cancel ends the handling; wait for the result while saving and avoid duplicate submissions.
6. Tell the employee the record is modified only when the workbench explicitly returns save success. If the record changed during review, show the latest record and differences again for the employee to reconfirm. On failure, keep entered content; when the result is unknown, check record status first and do not claim success or retry blindly.

When modification still fails after excluding record changes, permission, and input issues, explain the verified blocker and suggested handler, and suggest the employee submit reproduction steps, expected and actual results through the workbench's floating "Problem feedback" entry, optionally attaching screenshots or videos; feedback does not mean the modification succeeded.
