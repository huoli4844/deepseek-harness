---
description: "Browse YuanShu skills, agents and plugins from a DSH sidebar panel, with local install status."
kind: "package-bundle"
---

# @deepseek-ai/dsh-yuanshu-skills

English | [中文](README.zh.md)

## Summary

Browse YuanShu skills, agents and plugins, check local installation status and upload local entries. Backend skill and agent cards support editing and deletion. Plugin cards show publication status, tenant enablement, associated tenants and platform sharing. Authorized administrators can manage plugins, versions and role access. Uploaded versions require publication before distribution.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

Add a `yuanshu-skills` row with `apiUrl` on the DSH profile, sign in to YuanShu, then open **YuanShu market** in the sidebar. The top-right market search box filters card tabs locally and passes its keyword to the **Plugins market** backend query; the Plugins market has no second search box. The **Skills market** tab reads `GET /api/v1/skills`; **Install from source** posts to `/api/v1/skills/install-from-source`, **Import package** posts the selected file to `/api/v1/skills/import-package`, and download streams `/api/v1/skills/{id}/export-package`. The **Agents market** tab reads `GET /yuanshu-workbench/agent-store` and downloads from `GET /yuanshu-workbench/agent-store/{code}/{version}/download`; local install detection reads the same proxy's `local` endpoint. Backend skill and agent cards offer **Edit** and **Delete**: skills use `/yuanshu-skills/skills/{id}` (`GET` detail, `PUT` update, `DELETE ?force=true` delete) and load category options from `/yuanshu-skills/dicts/skill_category`, while agent edits post to `/yuanshu-skills/agents` and deletes call `DELETE /yuanshu-skills/agents/{code}`. The **Installed skills** tab merges the bundled `GET /yuanshu-workbench/skill-store/bundled` roster with the `local` endpoint; **Installed agents** merges Host agent presets with `local`; **Installed plugins** reads the Host plugin manager roster. **Upload** posts local skills to `/yuanshu-workbench/skill-store/local/upload`, local agents to `/yuanshu-workbench/agent-store/local/{code}`, and local plugins through the upload dialog: the dialog prefills plugin fields for user input, calls `POST /yuanshu-skills/workbench-plugins/local-package` to have the Host ZIP the installed package, then creates the plugin and uploads its first version with the existing `/api/v1/workbench-plugins` calls, displaying success or the failure reason in the dialog. The **Plugins market** tab directly displays the permission-aware backend plugin management list: calls `GET` and `POST /api/v1/workbench-plugins`, `PUT` and `DELETE /api/v1/workbench-plugins/{id}`, and multipart `POST /api/v1/workbench-plugins/{id}/versions`. Creating a plugin submits its key, name, scope, category, description, icon and mandatory flag, then uploads the first ZIP version with strict SemVer, workbench compatibility range and release notes. Plugin and version records are created unpublished. Platform administrators can publish plugins and versions, set a recommended published version, edit or delete records, and tenant administrators can update their tenant plugin settings. Listing and detail payloads are validated against the attachment API contract because the current OpenAPI leaves their nested item schemas incomplete. Tenant and role selectors load tenants from `GET /api/v1/tenants` (falling back to `GET /api/v1/user/tenants`) and enabled roles from `GET /api/v1/roles/all?status=1`; creating a plugin saves role authorization through `PUT /api/v1/workbench-plugins/{id}/roles` with `tenant_id`, `access_mode` (`all`, `roles` or `none`) and `role_ids`; plugin create and edit requests send `scope` and `platform_shared`, with platform sharing editable only for global plugins. The Host forwards the employee bearer token and active tenant. When a local item and its YuanShu backend entry (plugin, skill or agent) both expose a version and the versions differ, each card displays a version-mismatch notice: installed pages offer uploading the new version, while market pages offer downloading the backend version. Local skills and agents expose versions only when present in their metadata or manifest. Plugin-market mismatch detection compares the local plugin list with backend plugin details; plugin downloads use `GET /yuanshu-skills/workbench-plugins/{id}/versions/{versionID}/download` with fallback to `/yuanshu-skills/me/workbench-plugins/{id}/versions/{versionID}/download`. Uploading an installed plugin that matches an existing backend plugin uploads a new version to that plugin instead of creating another record.

<a id="understand-the-implementation"></a>
## Understand the implementation

- `src/skills-proxy.ts` maps market, skill and agent management, dictionary, tenant-list and plugin-management same-origin routes to YuanShu paths and rejects other methods.
- `src/index.ts` registers the prefix route on the Host web server, forwards `Authorization` and `X-Active-Tenant`, passes binary downloads through unchanged, serves `local-plugin-package.ts` ZIP packaging for installed plugins, and serves `/yuanshu-skills/builtin-plugins` for installer-bundled package names.
- `src/client/skills-store.ts` normalizes market data and assembles cards; backend plugin management is layered across `plugin-source.ts`, `plugin-response.ts`, `plugin-viewmodel.ts` and `plugin-operation.ts`, while backend skill and agent management is layered across `catalog-admin-source.ts`, `catalog-admin-viewmodel.ts`, `CatalogAdminDialog.tsx` and `CatalogAdminDialogView.tsx`.
- `src/client/SkillsMarket.tsx` renders the six tabs, hosting `PluginManagementContainer.tsx` directly in the Plugins market tab, `LocalPluginUploadDialog.tsx` for local plugin uploads and `CatalogAdminDialog.tsx` for backend skill and agent cards; `PluginManagement.tsx` renders the management list and forms, and `PluginForm.tsx` renders plugin, tenant and version fields; `TenantSelect.tsx` and `use-tenant-options.ts` load `/yuanshu-skills/tenants` with `/yuanshu-skills/user-tenants` fallback for owner tenant selection, while `RoleAccessFields.tsx` and `use-role-options.ts` load `/yuanshu-skills/roles/all` for access mode and role selection.
- `src/client/index.ts` injects the Host plugin manager roster reader into the Installed plugins tab through a slot `inject`, hides installer-bundled packages reported by `/yuanshu-skills/builtin-plugins` (the `presetPlugins` list plus installation dependencies), and merges backend-assigned plugins from `/yuanshu-tenant/state`.

<a id="model-experience"></a>
## Model Experience

None, as this package renders Host data in the browser and adds nothing to model requests.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Skills support editing basic information and deletion, but not publishing or execution. Agent cards support download, editing and deletion; installing agents still happens in settings. Agent deletion depends on the backend providing `DELETE /api/v1/apps/deepseek-harness/agents/{code}`.
- Backend plugin management requires the active YuanShu account to have the corresponding API permissions. Page uploads follow the backend attachment limit of 50 MiB, and the backend still validates ZIP contents. The OpenAPI schema leaves list item and version detail properties incomplete, so listing and detail responses are validated against the supplied plugin API contract.
- List fields are read defensively because the YuanShu OpenAPI schemas for these routes are generic; detail dialogs show the raw record.

### Dev Note

None.
