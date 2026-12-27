---
description: "Choose a built-in avatar or load a local VRM file and control the desktop overlay."
kind: "package-bundle"
---

# YuanShu avatar

English | [中文](README.zh.md)

## Summary

Signed-in employees can display a built-in portrait or a locally stored VRM model in an interactive overlay. The model supports idle motion, breathing, blinking and mouth movement during playback. Rendering runs on the client.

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

- Enable the avatar in settings and select a portrait or custom model. The desktop window and workbench share the same selection. The avatar defaults to off.
- Disabling the avatar stops listening and speech. The device retains per-tenant preferences.
- Open tasks for the current tenant. The desktop avatar window returns to the workbench first.
- Drag the desktop avatar window and return to the workbench. Window shortcuts remain available.
- Import a VRM file, check the idle motion, then reload and confirm the selection persists.
- Check the message on devices without WebGL and the reimport prompt after a loading failure.
- Hiding the avatar affects the current session. Removing it also clears the stored model.
- Disabling the plugin releases the overlay, listeners and animation loop.

## Controls

<a id="controls"></a>

Click the avatar to toggle [voice conversation](../yuanshu-avatar-voice/README.md), or drag to reposition it. Text chat opens the floating window. Captions show the current spoken phrase. On macOS, local playback volume drives the VRM mouth through `setMouthOpen`. Portraits display speaking status.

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
- The separate avatar window requires the desktop app.
- Models without `blink` or `aa` expressions may lack blinking or mouth animation without an error.

### Dev Note

None.
