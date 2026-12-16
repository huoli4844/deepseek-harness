# Agent Note: Tenant directories mounted after login

Status: proposed

English | [中文](2026-12-16-tenant-directory-plugin-loading.zh.md)

## Problem

The 元枢 workbench serves several tenants from one repository: `yuanshu-dev-base` holds login, tenant context, plugin lifecycle and generic UI, while each tenant branch adds its own plugins, pages and business rules ([AGENTS.md](../../../../AGENTS.md)). The tenant-specific plugin set is not data anywhere; it is written three times in code — [`YUANSHU_DESKTOP_BUNDLES`](../../../../apps/desktop/src/yuanshu-product.ts), the `launchBundles` list in [bin.ts](../../../../apps/cli/src/bin.ts) and the build loop in [start-desktop.sh](../../../../start-desktop.sh) — and skills are registered by explicit `SKILL.md` paths inside the workbench plugin ([index.ts](../../../../packages/experimental/yuanshu-platform-core/src/index.ts)). Every new tenant therefore costs code edits in three files, a new package, and a rebuild, and a build that carries many tenants loads every tenant's plugin code at boot whether that tenant is the one logging in or not.

## Proposal

Move the tenant-varying part of the workbench into per-tenant directories that ship inside the installation, and mount one of them after login instead of at boot.

- **Base boot stays tenant-free.** Login, tenant context, plugin lifecycle and shared services mount first, as they do today. No tenant plugin is imported before a tenant is known.
- **Each tenant owns one directory** under `tenants/<tenant-id>/` in the installation: `tenant.json` (manifest), `cordis.patch.yml` (the entries that tenant inserts), `skills/<skill>/SKILL.md` and `agents/<agent>/`. Adding a tenant is adding a directory and shipping it; the three hardcoded lists disappear.
- **A host service mounts the directory.** A new `tenantRuntime` host service reacts to the successful-login event with the tenant id taken from the login token, resolves `tenants/<id>/`, validates the manifest, inserts the directory's entries through the loader's runtime entry API ([tree.ts](../../../../vendor/loader/src/config/tree.ts)), and registers the directory's skills and agents. On logout, tenant switch, or token invalidation it removes those entries, disposes them, and returns to the base-only state.
- **Plugin code stays in the installation, never downloaded.** `tenants/` travels with the signed package like any other shipped file; the runtime never fetches executable code from the business backend. Skills and agent packets are documents and may later be refreshed from the existing skill store without changing this decision.

### Tenant directory layout

```text
tenants/<tenant-id>/
  tenant.json          manifest: identity, display name, backend addresses, enabled entries
  cordis.patch.yml     entries inserted for this tenant, same syntax as every other patch layer
  skills/<name>/SKILL.md
  agents/<name>/
```

`cordis.patch.yml` reuses the existing patch syntax so a tenant layer reads exactly like the `dsh/cordis.patch.yml` a package ships today; composition order stays bundle layers, profile user layer, `$DSH_HOME/cordis.patch.yml`, `--patch` overlays, and now the tenant layer last.

### `tenant.json`

| Field | Meaning |
| --- | --- |
| `id` | Tenant id; must equal the directory name and the id the login token reports, otherwise the mount fails loud. |
| `name` | Display name used by the workbench shell. |
| `apiUrl`, `mcpUrl`, `clientId` | Backend addresses this tenant's plugins talk to; replaces the environment defaults in the current patch file. |
| `entries` | Optional narrowing of the entries in `cordis.patch.yml`; absent means all of them. |
| `skills`, `agents` | Optional inclusion lists; absent means every directory found on disk. |

Validation happens once per login. A manifest that disagrees with the login tenant, names a missing entry, or references a skill directory without `SKILL.md` fails the mount with an actionable report instead of booting a silently base-only workbench.

### Login-time mounting

1. The renderer completes login and the host learns the tenant id from the token.
2. `tenantRuntime` resolves `tenants/<id>/`, validates the manifest, and inserts the entries. Entry consumers declare their service dependencies, so a tenant entry waiting on a base service stays pending rather than mounting against a half-built context.
3. Skills and agents found under the directory register through the same registries the workbench uses today; the code paths in `yuanshu-platform-core` become the base-owned subset only.
4. Logout, tenant switch and token invalidation dispose the tenant entries and their registrations before the login screen returns.

Mounting is not partial-tolerant: entries are collected and validated first, then inserted, and a failure while inserting disposes everything already inserted for that attempt and reports the tenant and entry that failed.

### Migration

1. Extract the current tenant entries from `YUANSHU_DESKTOP_BUNDLES`, `launchBundles` and the build list into `tenants/<tenant-id>/cordis.patch.yml`; keep the package list in each package's own metadata as today.
2. Turn the `SKILL.md` paths registered in `yuanshu-platform-core` into a directory scan of the base skill folder; move tenant-specific skills into their tenant directory.
3. Add `tenantRuntime` and its login/logout wiring, defaulting to base-only when no tenant directory exists yet.
4. Delete the three hardcoded lists once every shipped tenant has a directory; a repository gate then rejects new code that names tenant plugin packages outside `tenants/`.

## Alternatives considered

**Boot-time selection from the last logged-in tenant (no runtime mounting).** It needs no loader work: persist the tenant id after login, read it in the launcher, and add that tenant's patch before boot. It lost because switching tenant would require a restart, and the launcher — not the workbench — would own tenant knowledge, which keeps the coupling the user is trying to remove.

**Keep loading every tenant and filter at runtime by permission.** This is the smallest change and matches today's behavior, but it leaves every tenant's plugin code, tools and skills in the process, so a defect or a mis-scoped tool in one tenant can still reach another tenant's session. It was rejected as the target state; it stays only as the fallback if runtime mounting proves unsafe in the first tenant.

**Download the tenant directory from the business backend.** It would let a tenant ship without a new installation, but it turns a data endpoint into a code endpoint: remote, unsigned JavaScript inside the desktop process, plus signature, rollback and version-pinning work. Rejected for this change; skills may be refreshed as data later without touching plugin code.

**Keep one package per tenant in one branch and select by environment variable.** It removes the rebase cost between branches but not the code-level list, and it keeps all tenant packages installed.

## Acceptance criteria

- Adding a tenant requires exactly one new `tenants/<tenant-id>/` directory and no edits to `yuanshu-product.ts`, `bin.ts` or `start-desktop.sh`.
- Before login the process holds no tenant plugin, skill or agent; after a successful login the tenant's panels, tools and skills appear without a restart; after logout they are gone.
- A missing directory, an id mismatch, an unknown entry or a skill directory without `SKILL.md` fails the mount with a message naming the tenant and the offending path.
- The shipped installation contains only the declared tenants; a tenant whose directory is absent never mounts entries belonging to another tenant.
- Existing permission, A2UI confirmation and receipt rules are unchanged; no tenant directory can widen them.

## Risks

- Runtime insertion order is the main hazard: a tenant entry that mounts before its base dependency is available can start against a half-built context. Dependency declarations must cover every tenant entry, and the first tenant is the proof.
- Logout and tenant switch must release everything, including microphone capture, session bindings, slot registrations and tenant-scoped caches. A leak here is a cross-tenant data exposure, so the first fallback is a forced restart on tenant switch until teardown is proven.
- A failed mount can leave a half-registered workbench. Collecting and validating before inserting limits it, but the recovery path (full teardown, then base-only) must be explicit and user-visible.
- Tenant identity is trusted only from the login token; nothing in the renderer may choose a directory. A tenant id arriving from any other source is rejected.
- `tenants/` puts tenant names into the installation. Packaging and public-content review must confirm what a shipped installation reveals about which tenants exist.
- The static lists being removed are also what the build reads today; the build must switch to the same directory scan in the same change or the two selection paths will disagree.
