---
description: "YuanShu fixed configuration reader: validates one committed config/yuanshu.json for endpoints, app updates, plugin market indexes, and preset plugins."
kind: package-library
---
# @deepseek-ai/dsh-yuanshu-config

English | [中文](README.zh.md)

## Summary

Shared Host-side library that reads and validates the fixed `config/yuanshu.json` file. YuanShu Host plugins use it for backend endpoints and runtime options; the Desktop shell uses it for software update feed settings and the default plugin market indexes. The packaged Desktop build carries the same file under `resources/config/yuanshu.json`; deployments do not edit it at runtime.

## Table of Contents

- [Configuration fields](#configuration-fields)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Configuration fields

<a id="configuration-fields"></a>

| Field | Meaning |
|---|---|
| `endpoints.platformApi` | YuanShu identity and shared API base address. |
| `endpoints.mcpUrl` | YuanShu MCP endpoint. |
| `endpoints.dataApi` | Business data API base address. |
| `endpoints.doclibApi`, `endpoints.skillsApi`, `endpoints.feedbackApi`, `endpoints.loginApi`, `endpoints.tenantApi` | Document library, skill market, feedback, login, and tenant validation API bases. |
| `runtime.mcpClientId`, `runtime.mcpStartupTimeoutMs`, `runtime.mcpRequestTimeoutMs` | MCP client identifier and timeouts. |
| `runtime.tenantsDir` | Tenant plugin directory; relative paths resolve against the configuration root, and an empty value mounts no tenant plugins. |
| `appUpdate.url` | Software update root URL; empty disables online updates, and `appUpdate.urls` can override it per platform. A Gitee (`https://gitee.com/<owner>/<repo>`), GitCode (`https://gitcode.com/<owner>/<repo>`), or GitHub (`https://github.com/<owner>/<repo>`) public repository URL reads its releases, uses the release description as release notes, picks the highest SemVer release with a matching platform installer (`.zip` for macOS, `.exe` for Windows, `.AppImage` for Linux), and updates only when that version is newer than the running shell. Installers split into parts such as `app.zip.001`/`.002` or `app.zip.part1`/`.part2` are grouped when numbering starts at 1 and stays contiguous, downloaded in order, and joined into one installer before installation; incomplete groups are ignored. Other URLs append the current target directory (`mac-arm64`, `mac-x64`, `win-x64`, `linux-x64`) unless the URL already names it. |
| `appUpdate.urls.mac`, `appUpdate.urls.win`, `appUpdate.urls.linux` | Optional per-platform update source overrides for macOS, Windows, and Linux; a nonempty value replaces `appUpdate.url` for that platform, and empty or omitted values fall back to `appUpdate.url`. |
| `appUpdate.channel`, `appUpdate.autoCheck`, `appUpdate.checkIntervalMinutes`, `appUpdate.autoDownload`, `appUpdate.requireUserConfirmation` | Default channel, automatic check switch and interval, background download, and user-confirmation policy. |
| `pluginMarket.defaultIndexes` | Default plugin market index sources; users can still add other sources in market settings. |
| `pluginUpdates` | Preset plugin update mode (`manual`, `notify`, `auto`), check interval, apply timing, and build-script approval requirement. |
| `presetPlugins` | Offline preset plugin list with identifier, package name, and default enablement. |

A business branch enables online software updates by filling `appUpdate.url` with its update root or Gitee, GitCode, or GitHub public repository URL, and can set `appUpdate.urls.mac` and `appUpdate.urls.win` when macOS and Windows releases live in different public repositories; the base branch Desktop shell provides the updater, split-part assembly, release-note display, and version comparison.

<a id="model-experience"></a>
## Model Experience

None, as fixed configuration validation contributes no tools, prompts, or Session events.

#### KV Cache effect

No effect.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The file is read from a fixed location; set `YUANSHU_CONFIG_FILE` only for tests or local diagnostics.
- Invalid JSON, missing required endpoints, or malformed update settings fail immediately with the file path and field name.
- Preset plugin updates are performed by the separate updater plugin through the configured plugin market indexes; offline-only deployments keep the installation copies.

### Dev Note

None.
