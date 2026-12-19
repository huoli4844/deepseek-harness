---
description: "YuanShu preset plugin updater: checks configured plugin market indexes and updates overridable preset plugins."
kind: package-reference
---
# @deepseek-ai/dsh-yuanshu-plugin-updater

English | [中文](README.zh.md)

## Summary

A Host plugin that reads `presetPlugins`, `pluginUpdates`, and `pluginMarket.defaultIndexes` from `config/yuanshu.json`. It checks enabled preset plugins against the configured plugin market indexes and updates newer compatible versions through `pluginManager`, keeping the installation copy as the offline seed until a profile copy replaces it. The `manual` mode performs no automatic checks, `notify` records available versions, and `auto` applies updates; build-script approval follows `requireBuildScriptApproval`.

## Model Experience

None, as preset plugin update checks register no model-facing tools or Session events.

#### KV Cache effect

No effect.

## Known Limitations and Deferred Work

- Updates require the plugin market service and at least one readable configured index that lists the preset package.
- A replacement copy takes effect in the running process when HMR can reconcile it; otherwise the update waits for the next start and reports `restart-required`.
