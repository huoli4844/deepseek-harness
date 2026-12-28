---
description: "YuanShu organization panel: read-only department and member tree, unassigned member grouping, person attributes and quick search, registered as an independent plugin."
kind: "package-bundle"
---

# Organization Center (yuanshu-organization-center)

English | [中文](README.zh.md)

## Summary

The YuanShu Organization Center registers the independent Organization panel in the Harness sidebar. It reads the current employee's visible department tree and complete member directory through the existing same-origin proxy, displays a searchable tree down to each person, groups members without a matching department under a root node, and shows selected department or person attributes on the right. The plugin is read-only and performs no member writes.

## Table of Contents

- [Use this package](#use-this-package)
- [HTTP methods and paths (Host proxy)](#http-methods-and-paths-host-proxy)
- [Independent plugin operation](#independent-plugin-operation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Use this package

<a id="use-this-package"></a>

Employees and managers browse the organization tree within their account and tenant permissions. The panel registers the `yuanshu-organization-center` main panel (sidebar order 16, label `组织架构`).

- The left card shows a quick search input for department name, person name, account, role and department leader, plus an expandable tree with a `未匹配到部门` root group.
- The top-right summary uses compact cards for visible departments, total members, direct members of the selected department and unassigned members.
- Selecting a person shows member ID, account, tenant account, department, roles, status, email, phone and account timestamps. Selecting a department shows its leader, direct member count and subtree member count.

## HTTP methods and paths (Host proxy)

<a id="http-methods-and-paths-host-proxy"></a>

The browser uses only the existing YuanShu same-origin read-only proxy and reads credentials from `workbench-client-token` and `yuanshu-active-tenant` in `localStorage`.

| Request | Fields | Purpose |
| --- | --- | --- |
| `GET /yuanshu-workbench/organization/departments/tree` | `id`, `name`, `parent_id`, `leader`, `children` | Department tree and leaders |
| `GET /yuanshu-workbench/organization/users?page=&page_size=` | `id`, `username`, `nickname`, `department_id`, `status`, `roles`, `effective_roles`, `email`, `phone`, `tenant_username`, `created_at`, `updated_at` | Complete member directory, person nodes, attributes and counts |

Each source degrades independently: 401/403 shows a permission notice and other failures show a read failure; missing fields keep placeholders and source labels without fabricating values. Requests abort stale identity data when the account or tenant changes.

## Independent plugin operation

<a id="independent-plugin-operation"></a>

The package declares its own `dsh/cordis.patch.yml` and `@deepseek-ai/dsh-yuanshu-platform-core/client` external dependency, so it can be bundled as a preset or packaged from the local installed plugins list and submitted to the YuanShu plugin market as an independent plugin.

## Model Experience

None, as this package renders Host organization data in the browser and adds nothing to model requests.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The complete member directory is read in pages of 200 with a maximum of 50 pages; larger directories fail instead of showing partial results.
- The plugin only displays organization data; editing, enablement, role assignment and deletion stay in the YuanShu backend.

### Dev Note

Shared read-only fields, proxy helpers and styles come from `@deepseek-ai/dsh-yuanshu-platform-core/client`; the plugin keeps its own patch and bundle entry so it can be uploaded independently.
