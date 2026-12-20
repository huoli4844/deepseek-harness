---
name: yuanshu-drive-files
description: Find and download files from the current employee's personal drive or the public drive, or upload current workspace outputs to a drive.
---

# Drive file handling

## When to use

An employee wants to find files in the personal or public drive, download files to the current workspace, or upload a specific file from the current workspace.

## Steps

1. Confirm whether the employee means the personal drive or the public drive; ask first if unclear. Read the directories of the current space and enter folders level by level when needed.
2. Before downloading, verify the file name and directory. When names are duplicated, let the employee choose the specific file. After a successful download, give the actual saved location in the workspace.
3. Before uploading, verify the specific file in the current workspace and the target drive directory. For uploads to the public drive, clearly warn that the file will be visible to team members with access, and execute only after the employee explicitly asks for it.
4. After an upload or download completes, report the result based on the service receipt. On failure, keep the original file and target directory information, and suggest steps that can be retried.

## Boundaries

- Handle only spaces the current employee is authorized to access; do not look up other people's personal drives on their behalf.
- Upload only files in the current workspace; do not upload arbitrary local paths or an entire directory.
- The workbench watches the current workspace root and its subdirectories and automatically syncs changes to the personal drive; the drive folder name follows the workspace display name, and renaming the workspace renames the original folder accordingly. Updated files are kept as new versions, and unchanged content is skipped to avoid duplicate uploads. Git files, dependency caches, and temporary files are not treated as business workspace files. Files formally delivered with `present` in a conversation that are located in the current workspace are also automatically synced to the "对话交付" folder in the personal drive. The workbench must keep running and the employee must stay signed in; after a disconnection it periodically re-checks and retries.
- When file names conflict, a space is unavailable, or permissions are insufficient, state the facts plainly; never treat a request as issued as a completed action.

## Exception handling

When a file cannot be found, check the drive space, directory, and name; when a workspace file cannot be found, ask the employee for the path in the current workspace. When the service returns an error, state that the operation did not complete; if it still cannot be resolved through executable steps, suggest submitting reproduction steps and screenshots through the workbench's floating "问题反馈" entry.
