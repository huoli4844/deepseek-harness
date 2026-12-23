---
description: "Browse YuanShu skills, agents and plugins from a DSH sidebar panel, with local install status."
kind: "package-bundle"
---

# @deepseek-ai/dsh-yuanshu-skills

English | [中文](README.zh.md)

## Summary

This panel shows YuanShu skills and agents alongside the Host plugin roster. The **Installed skills** and **Installed agents** tabs show local entries separately, and their upload actions publish local skill directories or agent packages to the YuanShu backend. The plugin tab retains the local plugin roster and adds a permission-aware backend management view for paginated listings, details, plugin and version editing and deletion, tenant settings, and ZIP version uploads. New plugin forms accept global or tenant scope, plugin metadata and tenant ownership. Plugins and uploaded versions remain unpublished until an administrator publishes them and may mark a published version as recommended. The Host forwards requests to the YuanShu REST API with the employee's bearer token and active tenant; the browser only calls same-origin routes.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

Add a `yuanshu-skills` row with `apiUrl` on the DSH profile, sign in to YuanShu, then open **YuanShu market** in the sidebar. Skills and agent actions retain their existing same-origin endpoints. The plugin tab shows the Host plugin roster and provides **Manage backend plugins** for authorized accounts. That view calls `GET` and `POST /api/v1/workbench-plugins`, `PUT` and `DELETE /api/v1/workbench-plugins/{id}`, and multipart `POST /api/v1/workbench-plugins/{id}/versions`. Creating a plugin submits its key, name, scope, category, description, icon and mandatory flag, then uploads the first ZIP version with strict SemVer, workbench compatibility range and release notes. Plugin and version records are created unpublished. Platform administrators can publish plugins and versions, set a recommended published version, edit or delete records, and tenant administrators can update their tenant plugin settings. Listing and detail payloads are validated against the attachment API contract because the current OpenAPI leaves their nested item schemas incomplete. The Host forwards the employee bearer token and active tenant.

<a id="understand-the-implementation"></a>
## Understand the implementation

- `src/skills-proxy.ts` maps market and plugin-management same-origin routes to YuanShu paths and rejects other methods.
- `src/index.ts` registers the prefix route on the Host web server, forwards `Authorization` and `X-Active-Tenant`, and passes binary downloads through unchanged.
- `src/client/skills-store.ts` normalizes market data and assembles cards; `plugin-source.ts` owns backend plugin management requests and `plugin-viewmodel.ts` maps form fields.
- `src/client/SkillsMarket.tsx` renders market cards; `PluginManagementContainer.tsx` coordinates plugin operations and `PluginManagement.tsx` renders the management list and forms.
- `src/client/index.ts` injects the Host plugin manager roster reader into the plugins tab through a slot `inject`.

## Model Experience

None, as this package renders Host data in the browser and adds nothing to model requests.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

- The first version does not publish, edit or execute skills; it only browses, installs, imports and exports. Agent cards offer download; installing agents still happens in settings.
- Backend plugin management requires the active YuanShu account to have the corresponding API permissions. The OpenAPI schema leaves list item and version detail properties incomplete, so listing and detail responses are validated against the supplied plugin API contract.
