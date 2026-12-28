---
description: "YuanShu profile panel: read-only personal profile, positions, tenant and access overview, registered as an independent plugin."
kind: "package-bundle"
---

# Profile Center (yuanshu-profile-center)

English | [中文](README.zh.md)

## Summary

The YuanShu Profile Center registers the independent Profile panel in the Harness sidebar. It reads the current employee's identity, workbench profile, position definitions, position assignments and employee access through the existing same-origin proxy and renders a read-only overview of basic information, current and concurrent positions, tenant and permission codes.

## Table of Contents

- [Use this package](#use-this-package)
- [HTTP methods and paths (Host proxy)](#http-methods-and-paths-host-proxy)
- [Independent plugin operation](#independent-plugin-operation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Use this package

<a id="use-this-package"></a>

Employees view their own profile, positions, tenant and permission overview within current account permissions. The panel registers the `yuanshu-profile-center` main panel (sidebar order 26, label `个人中心`). Tenant switching and sign-out stay in the native Harness account menu; the panel provides no profile editing, password change or authorization actions.

## HTTP methods and paths (Host proxy)

<a id="http-methods-and-paths-host-proxy"></a>

The browser uses only the existing YuanShu same-origin read-only proxy and reads credentials from `workbench-client-token` and `yuanshu-active-tenant` in `localStorage`.

| Request | Fields | Purpose |
| --- | --- | --- |
| `GET /yuanshu-workbench/identity/me` | `id`, `username`, `nickname`, `roles`, `email`, `phone`, `created_at` | Basic information |
| `GET /yuanshu-workbench/identity/profile` | `active_roles`, `department`, `position`, `employee_no`, `supervisor`, `tenant`, `workbench` | Workbench profile and tenant |
| `GET /yuanshu-workbench/identity/positions` | `list[].id`, `name`, `description` | Position catalog and duties |
| `GET /yuanshu-workbench/user-positions?user_id=` | assignment `position_id`, `is_primary`, `status`, effective dates and related fields | Current and concurrent positions |
| `POST /yuanshu-workbench/employee-access` | `userId`, `tenantId`, `roles`, `permissions` | Read-only permission overview |

Each source degrades independently: 401/403 shows a permission notice and other failures show a read failure; missing fields keep placeholders and source labels without fabricating values. Requests discard stale identity data when the account or tenant changes.

## Independent plugin operation

<a id="independent-plugin-operation"></a>

The package declares its own `dsh/cordis.patch.yml` and `@deepseek-ai/dsh-yuanshu-platform-core/client` external dependency, so it can be bundled as a preset or packaged from the local installed plugins list and submitted to the YuanShu plugin market as an independent plugin.

## Model Experience

None, as this package renders Host identity and access data in the browser and adds nothing to model requests.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The panel does not provide tenant switching, sign-out, profile editing, password changes, notification preference saving or permission authorization; those actions stay in the Harness account menu or YuanShu backend.
- Position assignments are filtered to the current Beijing business date and the current employee; missing catalog entries remain placeholders with their source labels.

### Dev Note

Shared read-only fields, proxy helpers and styles come from `@deepseek-ai/dsh-yuanshu-platform-core/client`; the plugin keeps its own patch and bundle entry so it can be uploaded independently.
