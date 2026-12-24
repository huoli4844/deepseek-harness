---
description: "Browse YuanShu skills, agents and plugins from a DSH sidebar panel, with local install status."
kind: "package-bundle"
---

# @deepseek-ai/dsh-yuanshu-skills

English | [中文](README.zh.md)

## Summary

This panel shows the YuanShu skills, agents and plugins markets alongside locally installed entries. The **Skills market**, **Agents market** and **Plugins market** tabs show backend entries; the **Installed skills**, **Installed agents** and **Installed plugins** tabs show local entries, with upload actions for local skills, local agents and local plugins. The **Plugins market** tab directly hosts permission-aware backend plugin management for paginated card listings, details, plugin and version editing and deletion, tenant settings, and ZIP version uploads; cards show publication state, tenant enablement, associated tenant and platform sharing, and tenant owners can edit their tenant plugin metadata. The market header search box filters card tabs and sends the keyword to the Plugins market backend query. Uploading an installed plugin opens a dialog for the plugin metadata, packages the local plugin through the Host and submits it as a new plugin plus first version, reporting success or failure in the dialog. New plugin forms accept global or tenant scope, plugin metadata, platform sharing and tenant ownership; tenant scope selects `owner_tenant_id` from the backend tenant list, and forms select an access mode with optional tenant roles before saving role authorization through `PUT /api/v1/workbench-plugins/{id}/roles`. Plugins and uploaded versions remain unpublished until an administrator publishes them and may mark a published version as recommended. The Host forwards requests to the YuanShu REST API with the employee's bearer token and active tenant; the browser only calls same-origin routes.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

Add a `yuanshu-skills` row with `apiUrl` on the DSH profile, sign in to YuanShu, then open **YuanShu market** in the sidebar. The top-right market search box filters card tabs locally and passes its keyword to the **Plugins market** backend query; the Plugins market has no second search box. The **Skills market** tab reads `GET /api/v1/skills`; **Install from source** posts to `/api/v1/skills/install-from-source`, **Import package** posts the selected file to `/api/v1/skills/import-package`, and download streams `/api/v1/skills/{id}/export-package`. The **Agents market** tab reads `GET /yuanshu-workbench/agent-store` and downloads from `GET /yuanshu-workbench/agent-store/{code}/{version}/download`; local install detection reads the same proxy's `local` endpoint. The **Installed skills** tab merges the bundled `GET /yuanshu-workbench/skill-store/bundled` roster with the `local` endpoint; **Installed agents** merges Host agent presets with `local`; **Installed plugins** reads the Host plugin manager roster. **Upload** posts local skills to `/yuanshu-workbench/skill-store/local/upload`, local agents to `/yuanshu-workbench/agent-store/local/{code}`, and local plugins through the upload dialog: the dialog prefills plugin fields for user input, calls `POST /yuanshu-skills/workbench-plugins/local-package` to have the Host ZIP the installed package, then creates the plugin and uploads its first version with the existing `/api/v1/workbench-plugins` calls, displaying success or the failure reason in the dialog. The **Plugins market** tab directly displays the permission-aware backend plugin management list: calls `GET` and `POST /api/v1/workbench-plugins`, `PUT` and `DELETE /api/v1/workbench-plugins/{id}`, and multipart `POST /api/v1/workbench-plugins/{id}/versions`. Creating a plugin submits its key, name, scope, category, description, icon and mandatory flag, then uploads the first ZIP version with strict SemVer, workbench compatibility range and release notes. Plugin and version records are created unpublished. Platform administrators can publish plugins and versions, set a recommended published version, edit or delete records, and tenant administrators can update their tenant plugin settings. Listing and detail payloads are validated against the attachment API contract because the current OpenAPI leaves their nested item schemas incomplete. Tenant and role selectors load tenants from `GET /api/v1/tenants` (falling back to `GET /api/v1/user/tenants`) and enabled roles from `GET /api/v1/roles/all?status=1`; creating a plugin saves role authorization through `PUT /api/v1/workbench-plugins/{id}/roles` with `tenant_id`, `access_mode` (`all`, `roles` or `none`) and `role_ids`; plugin create and edit requests send `scope` and `platform_shared`, with platform sharing editable only for global plugins. The Host forwards the employee bearer token and active tenant.

<a id="understand-the-implementation"></a>
## Understand the implementation

- `src/skills-proxy.ts` maps market, tenant-list and plugin-management same-origin routes to YuanShu paths and rejects other methods.
- `src/index.ts` registers the prefix route on the Host web server, forwards `Authorization` and `X-Active-Tenant`, passes binary downloads through unchanged, and serves `local-plugin-package.ts` ZIP packaging for installed plugins.
- `src/client/skills-store.ts` normalizes market data and assembles cards; backend plugin management is layered across `plugin-source.ts`, `plugin-response.ts`, `plugin-viewmodel.ts` and `plugin-operation.ts`.
- `src/client/SkillsMarket.tsx` renders the six tabs, hosting `PluginManagementContainer.tsx` directly in the Plugins market tab and `LocalPluginUploadDialog.tsx` for local plugin uploads; `PluginManagement.tsx` renders the management list and forms, and `PluginForm.tsx` renders plugin, tenant and version fields; `TenantSelect.tsx` and `use-tenant-options.ts` load `/yuanshu-skills/tenants` with `/yuanshu-skills/user-tenants` fallback for owner tenant selection, while `RoleAccessFields.tsx` and `use-role-options.ts` load `/yuanshu-skills/roles/all` for access mode and role selection.
- `src/client/index.ts` injects the Host plugin manager roster reader into the Installed plugins tab through a slot `inject`.

## Model Experience

None, as this package renders Host data in the browser and adds nothing to model requests.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

- The first version does not publish, edit or execute skills; it only browses, installs, imports and exports. Agent cards offer download; installing agents still happens in settings.
- Backend plugin management requires the active YuanShu account to have the corresponding API permissions. Page uploads follow the backend attachment limit of 50 MiB, and the backend still validates ZIP contents. The OpenAPI schema leaves list item and version detail properties incomplete, so listing and detail responses are validated against the supplied plugin API contract.
- List fields are read defensively because the YuanShu OpenAPI schemas for these routes are generic; detail dialogs show the raw record.
