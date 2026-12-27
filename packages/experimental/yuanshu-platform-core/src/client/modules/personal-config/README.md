# Personal settings sync

English | [中文](README.zh.md)

The personal settings tab expands the full JSON by default and shows loading, pending, saving, saved and failed states with a retry button. Changes in settings and personal pages save automatically without manual JSON editing.

## Configuration format

The active tenant and signed-in user share the configuration name `yuanshu-workbench-v1` under their own account. The JSON uses `schemaVersion=1`.

| Field | Contents |
| --- | --- |
| appearance | Existing theme and textSize options |
| assistant | Assistant position, close on knowledge base entry, hide on exit and edge opening preferences |
| personalPages | Page names, order, visibility and controlled card settings |
| skills | Current session skill names and modelInvocable flags |
| agents | Registered agent IDs, names and isDefault flags |
| logging | The current Host log directory from `/yuanshu-workbench/logs/info`, synced as `directory` |

The client reads skills when chat becomes ready and after package installation or removal. A missing session or failed read leaves the cloud list intact. Restoring on another device preserves that list without running skill code, downloading files, installing packages or granting permissions. Use package management for missing packages. The configuration excludes tokens, chats, permission overrides and the backend capability catalog. Its only absolute local path, `logging.directory`, records the current device’s log folder and triggers no filesystem operations.

## Reads and writes

The same-origin `/yuanshu-workbench/personal-config` proxy restricts `/api/v1/user/configs` to the current user. It verifies login, active tenant and write origin. Callers cannot supply another upstream address or user ID. The backend authorizes the current user in the current tenant. No separate permission mapping or create preview bypass applies.

After login the client searches all pages by name, loads details and validates the version and page definitions before applying cloud settings and enabling automatic saves. Local settings initialize an absent configuration. Duplicate names or unsupported versions stop synchronization with a warning. Local appearance and page edits made during loading survive.

A 600 ms delay combines successive edits. Saves run sequentially and capture the latest edits after any in-flight save. Failures cache pending JSON by tenant and user for restoration at login and retry on reconnect or request. An uncertain initial POST triggers another lookup before creation. Saved status requires a valid ID and matching JSON regardless of property order.

The backend replaces the entire document without ETags, conditional version checks or idempotency keys. Concurrent saves from different devices can overwrite earlier changes. Sync carries no skill or agent files and cannot guarantee availability on another device.

## Verification

Coverage includes login, automatic and combined saves, retained failures, uncertain creation, concurrent edits, tenant changes, proxy restrictions, page validation and JSON display. A temporary configuration was used for cloud list, create, detail and update checks and then removed. Existing user configurations stayed unchanged.
