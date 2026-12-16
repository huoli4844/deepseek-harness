---
description: "Browse YuanShu skills, agents and plugins from a DSH sidebar panel, with local install status."
kind: "package-bundle"
---

# @deepseek-ai/dsh-yuanshu-skills

English | [中文](README.zh.md)

## Summary

This panel shows skills, agents and local plugins published by YuanShu as cards, and marks each card with its local install status: skills are matched by name against the installed directories under `$DSH_HOME/skills` and the bundled platform skills, agents are matched by code against local packages under `$DSH_HOME/agents`, and plugins come from the Host plugin manager roster with their enabled state. The **Local skills** and **Local agents** tabs show the installed entries separately (merging bundled skills / Host presets with the local directories, deduplicated by name), and the card's top-right action uploads the local skill directory or agent package to the YuanShu backend for other employees to download. The skills tab keeps installing from a source address, importing a skill package file and downloading exported packages. The Host forwards YuanShu requests to the YuanShu REST API with the employee's bearer token and active tenant; the browser only calls same-origin routes.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

The desktop profile uses `YUANSHU_REMOTE_API_URL` for the YuanShu API, matching the platform core. Set this variable when the backend uses another address. Add a `yuanshu-skills` row with `apiUrl` on other DSH profiles, sign in to YuanShu, then open **YuanShu market** in the sidebar. The skills tab reads `GET /api/v1/skills`; **Install from source** posts to `/api/v1/skills/install-from-source`, **Import package** posts the chosen file to `/api/v1/skills/import-package`, and **Download** streams `/api/v1/skills/{id}/export-package`. The agents tab reads the backend catalog through the workbench proxy `GET /yuanshu-workbench/agent-store`, and downloads through `GET /yuanshu-workbench/agent-store/{code}/{version}/download`; install matching reads the proxy's `local` endpoint. The **Local skills** tab merges `GET /yuanshu-workbench/skill-store/bundled` with the `local` endpoint; the **Local agents** tab merges the Host agent preset registry with the `local` endpoint. Uploading a skill posts to `/yuanshu-workbench/skill-store/local/upload` and uploading an agent posts to `/yuanshu-workbench/agent-store/local/{code}`. The plugins tab reads the Host plugin manager roster and shows an empty list when that service is absent. Each tab shows its entry count, and the search box at the page's top right filters the cards by name, description and tags.

<a id="understand-the-implementation"></a>
## Understand the implementation

- `src/skills-proxy.ts` maps the eight same-origin routes to YuanShu paths and rejects other methods.
- `src/index.ts` registers the prefix route on the Host web server, forwards `Authorization` and `X-Active-Tenant`, and passes binary downloads through unchanged.
- `src/client/skills-store.ts` is the only request layer; it normalizes `data.list`, `data.items` and plain arrays, and assembles market cards with install status per tab.
- `src/client/SkillsMarket.tsx` renders the category tabs, the card grid, the install and import dialogs, the raw detail dialog and the download action.
- `src/client/index.ts` injects the Host plugin manager roster reader into the plugins tab through a slot `inject`.

## Model Experience

None, as this package renders Host data in the browser and adds nothing to model requests.

#### KV Cache effect

None.

## Known Limitations and Deferred Work

- The first version does not publish, edit or execute skills; it only browses, installs, imports and exports. Agent cards offer download; installing agents still happens in settings.
- The YuanShu backend has no plugin catalog API yet, so the plugins tab only shows locally installed plugins.
- List fields are read defensively because the YuanShu OpenAPI schema for these routes is generic; the detail dialog shows the raw record.
