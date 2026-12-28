---
description: "YuanShu tenant runtime: mounts the logged-in tenant's plugin directory after login and releases it on logout."
kind: package-bundle
---
# @deepseek-ai/dsh-yuanshu-tenant-runtime

English | [中文](README.zh.md)

## Summary

An experimental Host plugin for YuanShu. After login it verifies the employee and tenant, reads the role-effective plugins from `/api/v1/me/workbench-plugins`, downloads missing versions into a local cache, and mounts them through the running Loader. It releases them on logout or tenant switch; when the backend is unavailable it reuses the last cached manifest or falls back to the development `tenants/<tenant-id>/` directories. Base plugins and shared skills and agents stay loaded; this package only mounts tenant-specific plugins. Plugins named by `presetPlugins` are shipped with the installer and are skipped when the backend list returns them, so they are neither downloaded nor mounted twice.

## Table of Contents

- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

<a id="model-experience"></a>
## Model Experience

### Tenant plugins

#### What the model sees

The plugin does not register tools, prompts, or messages. It only mounts the tenant plugin entries declared in `tenants/<tenant-id>/cordis.patch.yml`; those plugins define their own model-facing surfaces.

#### Token effect

This package adds no tokens. Mounted tenant plugins may add their own tools or prompts when they load.

#### KV Cache effect

None; the package does not assemble or send model requests.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Effective plugins come from backend tenant and role configuration; `runtime.tenantsDir` in `config/yuanshu.json` remains as a development fallback when no cached manifest exists (see [tenants/README.md](../../../tenants/README.md)). Loaded plugin versions, package paths and SHA-256 values are stored per employee in the local SQLite database `$DSH_HOME/yuanshu-workbench/plugins/plugins.sqlite`; the next login reuses matching local records and downloads only added or changed versions. Downloaded packages are verified against the backend SHA-256 and size, then cached by plugin and version under `$DSH_HOME/yuanshu-workbench/plugins`; a failed download reuses the previous cached version when available and skips the plugin otherwise.
- A local development directory only inserts entries or overrides `disabled` and `config` on existing entries; `!!js` expressions in `cordis.patch.yml` are rejected. When the backend manifest names the same package and the local entry's package version is newer, the local entry is mounted and the backend version is not downloaded.
- Swapping tenants disposes the previous tenant before mounting the next; a failed mount leaves the workbench on base plugins and reports the failing path.

### Dev Note

None.
