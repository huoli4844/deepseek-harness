---
description: "Capture microphone segments and play or interrupt speech in YuanShu client plugins."
kind: "package-bundle"
---

# YuanShu voice runtime

English | [中文](README.zh.md)

## Summary

Client plugins share microphone capture and speech playback through `ctx.voice`. They can mute capture during playback, prepare the next sentence and interrupt speech. The caller chooses the recognition service and manages the conversation.

## Table of Contents

- [Responsibilities](#responsibilities)
- [Client API](#client-api)
- [Integration](#integration)
- [Consumer](#consumer)
- [Verification](#verification)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Responsibilities

<a id="responsibilities"></a>

- Capture delivers 16 kHz WAV segments after pauses. Playback tries desktop streaming, complete desktop synthesis and then system speech.
- Callers handle recognition through `remote.speech`, wake words, conversations, captions and avatars.
- The runtime adds no Host routes, reads no business data and saves no microphone recordings.

## Client API

<a id="client-api"></a>

Import the service types from `@deepseek-ai/dsh-yuanshu-voice-runtime/client` and use `ctx.voice`.

| Member | Behavior |
| --- | --- |
| `listen(options)` | Returns a handle with `start`, `setMuted` and `stop`. `onSegment` receives WAV data, `onSpeechChange` reports speech boundaries and `onError` reports capture failures. Omitting `frameMs` and `vad` uses `@deepseek-ai/dsh-client-audio-runtime` defaults. |
| `speak(text, options)` | Uses `options.voice.id` for the desktop bridge and `profile` for system speech. `volume` drives mouth animation. `next` prepares the next sentence for complete synthesis. |
| `cancelSpeech()` | Stops playback and discards prefetched audio. |
| `speechAvailable` | Indicates whether system or desktop synthesis is available. |

Callers translate `SpeechFailure.kind` into a user message. `unavailable` means there is no playback implementation and `failed` means synthesis or playback failed. Unloading releases active microphones.

## Integration

<a id="integration"></a>

Declare `voice` in Cordis `inject`, add the package to `dsh.client.inject` and import its client types. See the [service implementation](src/client/service.ts) for the listening handle. Register `stop()` with the caller’s disposal scope before calling `start()`. Pass the WAV bytes received by `onSegment` to the selected recognizer.

## Consumer

<a id="consumer"></a>

`@deepseek-ai/dsh-yuanshu-avatar-voice` uses capture and playback while retaining responsibility for wake words, recognition, sessions and captions.

## Verification

<a id="verification"></a>

1. Check that the selected system voice speaks and the desktop bridge takes priority when available. Observe the volume callback.
2. Verify that `setMuted(true)` suspends segment delivery and `setMuted(false)` resumes it.
3. Confirm that `cancelSpeech()` stops the current sentence and cancels prefetched speech.
4. Stop capture or unload the plugin and check the system microphone indicator.

<a id="model-experience"></a>
## Model Experience

### Audio delivery

#### What the model sees

`ctx.voice` hands audio to its caller and contributes no messages.

#### Token effect

Only text submitted by the caller contributes input tokens.

#### KV Cache effect

Playback does not change the request prefix.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Capture requires microphone permission. Playback depends on desktop synthesis or an available system voice.

### Dev Note

None.
