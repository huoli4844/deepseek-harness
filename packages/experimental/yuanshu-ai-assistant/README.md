---
description: "Open and position a floating chat window using the signed-in employee’s existing assistant session."
kind: "package-bundle"
---

# YuanShu text assistant

English | [中文](README.zh.md)

## Summary

Choose text chat on the avatar to open a floating conversation. Drag the title bar to move it or drag an edge or corner to resize it. The window remembers its position and size locally. Minimizing it keeps the conversation.

## Table of Contents

- [Access and behavior](#access-and-behavior)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Access and behavior

<a id="access-and-behavior"></a>

The `shell.overlay` contribution opens when the avatar or a business plugin calls `service.request()`. It has no separate launcher. The window uses the native composer, workspace picker and A2UI confirmations. The `yuanshuAssistant` service from `yuanshu-platform-core` supplies the authorized session and business access. The window adds no backend routes, database connections or credential storage.

- Switching panels keeps the chat open. If the initial connection fails, retry in the window without leaving the current page.
- Disabling the plugin removes the window and its listeners. The session stays with the assistant service.

<a id="model-experience"></a>
## Model Experience

### Text chat

#### What the model sees

The session supplied by `ctx.yuanshuAssistant` receives the message with its authorized tools. The window adds no instructions or tools.

#### Token effect

Moving or opening the window adds no tokens.

#### KV Cache effect

Window state does not change the request prefix.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Opening a new session requires YuanShu platform services and an authorized employee account.

### Dev Note

None.
