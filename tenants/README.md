# Tenant plugin directories

English | [中文](README.zh.md)

Tenant-specific plugins are not part of the base launch lists, and the YuanShu backend does not return them. Which plugins a tenant has is maintained by hand in the repository and the installation: after login, `@deepseek-ai/dsh-yuanshu-tenant-runtime` reads `<tenant-id>/` under this directory using the tenant identity from the login token; when no directory exists, no tenant plugin is mounted.

## Directory convention

- The directory name is the tenant identity: the tenant's `tenantCode` or `tenantId`, matching `^[A-Za-z0-9_-]{1,64}$` and equal to the value returned by the login token.
- Every tenant directory contains exactly two files: `tenant.json` and `cordis.patch.yml`.
- The base branch carries no tenant directory; a tenant branch commits only its own tenant directory.
- Skills and agents are maintained by the base package `yuanshu-platform-core` and never go into a tenant directory.

## Example

`tenants/hangyu/tenant.json`:

```json
{
  "id": "hangyu",
  "name": "航宇智造",
  "entries": ["yuanshu-hangyu"]
}
```

`tenants/hangyu/cordis.patch.yml`:

```yaml
- insert:
    - id: yuanshu-hangyu
      name: '@deepseek-ai/dsh-yuanshu-hangyu'
```

`id` must equal the directory name. `entries` is optional; without it every `insert` entry in the patch is enabled. A patch may only insert entries or override `disabled` and `config` on an existing entry by `id`; `!!js` expressions are rejected.

## Local development

1. Create the two files under `tenants/<tenant-id>/` and put the plugin package itself under `packages/experimental/`, shipped with the installation.
2. Set `runtime.tenantsDir` in the fixed `config/yuanshu.json` to `tenants` (a relative path resolves against the configuration root) or an absolute path; an installed build points it at the `tenants/` directory inside the installation.
3. After logging in to that tenant, the workbench client calls `/yuanshu-tenant/activate`. When the host cannot find the directory, its log names the missing path; `GET /yuanshu-tenant/state` shows the mounted tenant.
4. Logout or tenant switch releases the mounted entries. Do not edit `YUANSHU_DESKTOP_BUNDLES`, the `launchBundles` list in `apps/cli/src/bin.ts`, or the tenant plugin list in `start-desktop.sh`.
