---
description: "YuanShu tenant runtime: mounts the logged-in tenant's plugin directory after login and releases it on logout."
kind: package-library
---
# @deepseek-ai/dsh-yuanshu-tenant-runtime

English | [中文](README.zh.md)

## Summary

An experimental Host plugin for YuanShu. After login it reads `tenants/<tenant-id>/` from the installation, validates `tenant.json` and `cordis.patch.yml`, and mounts that tenant's plugin entries through the running Loader. It releases them on logout or tenant switch. Base plugins and shared skills and agents stay loaded; this package only mounts tenant-specific plugins.

## Model Experience

### Tenant plugins

#### What the model sees

The plugin does not register tools, prompts, or messages. It only mounts the tenant plugin entries declared in `tenants/<tenant-id>/cordis.patch.yml`; those plugins define their own model-facing surfaces.

#### Token effect

This package adds no tokens. Mounted tenant plugins may add their own tools or prompts when they load.

#### KV Cache effect

None; the package does not assemble or send model requests.

## Known Limitations and Deferred Work

- Tenant directories are not provided by the backend; developers maintain them in the repository or the installation. `runtime.tenantsDir` in `config/yuanshu.json` selects the root directory, with relative paths resolved against the configuration root (see [tenants/README.md](../../../tenants/README.md)); when a directory is missing, the host log names the missing path.
- Plugin code ships inside the installation and is never downloaded from the backend.
- A tenant directory only inserts entries or overrides `disabled` and `config` on existing entries; `!!js` expressions in `cordis.patch.yml` are rejected.
- Swapping tenants disposes the previous tenant before mounting the next; a failed mount leaves the workbench on base plugins and reports the failing path.
