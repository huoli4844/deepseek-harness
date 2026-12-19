---
description: "YuanShu sign-in and shared fixed configuration for the Harness apps."
kind: "package-group"
---

# yuanshu/ — YuanShu sign-in and fixed configuration

English | [中文](README.zh.md)

## Summary

Use this group to connect Harness Web sign-in to YuanShu and to share the fixed YuanShu configuration across Host plugins and Desktop. The login server serves the built sign-in page and handles the authenticated return to the Web app; the configuration library reads and validates `config/yuanshu.json`.

## Table of Contents

- [Packages](#packages)
- [Related documentation](#related-documentation)
- [Dev Note](#dev-note)

-----

<a id="packages"></a>
## Packages

These packages integrate with the Harness HTTP server, Host plugins, and Desktop.

| Package | Role |
|---|---|
| [`yuanshu-login-server`](yuanshu-login-server/README.md) | Serves the login page and handles the browser sign-in handoff |
| [`yuanshu-config`](yuanshu-config/README.md) | Reads and validates the fixed `config/yuanshu.json` for endpoints, software updates, and plugin settings |

<a id="related-documentation"></a>
## Related documentation

- [HTTP server subsystem](../../docs/subsystems/web-server.md) — route registration and request admission.

<a id="dev-note"></a>
## Dev Note

None.
