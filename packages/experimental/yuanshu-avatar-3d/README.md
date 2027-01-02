---
description: "Choose a built-in avatar or load a local VRM file and control the desktop overlay."
kind: "package-bundle"
---

# YuanShu avatar

English | [中文](README.zh.md)

## Summary

Implementation of the YuanShu shell avatar overlay and settings section. This branch keeps the avatar fixed off: the settings toggle is disabled, the overlay, wake word and voice reminders stay inactive, and the avatar window and its shortcuts are unavailable.

The `shell.overlay` contribution adds no navigation item, backend API, database access, credential storage or employee permissions.

## Table of Contents

- [Access and storage](#access-and-storage)
- [Verification](#verification)
- [Controls](#controls)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Access and storage

<a id="access-and-storage"></a>

The browser stores imported models in the `yuanshu-avatar-3d` IndexedDB database on this device. Choosing the sample downloads a pixiv three-vrm example from `cdn.jsdelivr.net`. Local models are not uploaded.

## Verification

<a id="verification"></a>

- The avatar stays fixed off in this branch. The settings toggle under Settings → Avatar remains disabled with a notice, and previously stored enabled preferences no longer take effect.
- Desktop window modes offer only the full workbench and compact chat. The avatar window entry and shortcut controls are hidden, and window switch requests are rejected.
- Disabling the plugin releases the overlay, listeners and animation loop.

## Controls

<a id="controls"></a>

These controls stay inactive while the avatar is off. Click the avatar to toggle [voice conversation](../yuanshu-avatar-voice/README.md), or drag to reposition it. Text chat opens the floating window. Captions show the current spoken phrase. On macOS, local playback volume drives the VRM mouth through `setMouthOpen`. Portraits display speaking status.

<a id="model-experience"></a>
## Model Experience

### Avatar controls

#### What the model sees

Voice and text plugins submit requests. The avatar in `shell.overlay` submits no messages.

#### Token effect

Model files and animation frames add no tokens.

#### KV Cache effect

Changing the avatar leaves the conversation prefix unchanged.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Large models may slow rendering. Import does not check mesh or texture budgets.
- The avatar feature is fixed off on this branch and offers no entry point to enable it.
- Models without `blink` or `aa` expressions may lack blinking or mouth animation without an error.

### Dev Note

None.
