---
description: "Standalone continuous voice-conversation plugin: after one tap the microphone stays open, utterances are segmented on natural pauses and sent automatically, and replies are read aloud until the user speaks again."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-voice-conversation

English | [中文](README.zh.md)

## Summary

A standalone continuous voice-conversation plugin: after one tap on the microphone the listener stays open, utterances are segmented on natural pauses, recognized, and sent automatically; when the assistant's reply finishes it is read aloud, and the moment the user starts speaking the playback is interrupted.

## Table of Contents

- [Working with built-in voice input](#working-with-built-in-voice-input)
- [Usage](#usage)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Working with built-in voice input

<a id="working-with-built-in-voice-input"></a>

- The built-in voice input owns `conversation.input.activity` (exclusive seat); this plugin owns the right control area `conversation.input.right` and the status bar `conversation.input.dock`.
- The built-in voice input is "press once, speak one utterance, get a draft"; this plugin is "always-on listening, automatic sending, spoken replies".
- Each holds its own `getUserMedia` stream and copy namespace, and neither references the other's runtime values.

## Usage

<a id="usage"></a>

1. Enable the plugin in the plugin list (the desktop profile's `cordis.patch.yml` already inserts the `ui-voice-conversation` row).
2. A phone icon appears next to the model selector; click it and grant microphone permission to start listening.
3. After finishing a sentence, pause for about 0.7 seconds and the plugin recognizes and sends it automatically.
4. When the assistant's reply finishes it is read aloud; while it plays, just start speaking to interrupt and begin the next utterance.
5. Click the button again (or "End voice conversation" on the status bar) to exit.

Speech recognition reuses the existing `remote.speech` and requires the built-in voice-input bundle to be enabled with its model prepared; while it is not ready, the recognition-failure notice is shown.

<a id="model-experience"></a>
## Model Experience

### Continuous voice input

#### What the model sees

Recognized text enters the draft through `inputActions.insertText` and is submitted as an ordinary user message. While the composer is busy, listening continues and the latest recognition is retained.

#### Token effect

Recognized text uses the same input tokens as typed text. Playback adds no messages or tool calls.

#### KV Cache effect

Reading the answer aloud leaves the submitted message and request prefix unchanged.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Speech synthesis uses the browser's `speechSynthesis`; availability and voices depend on the operating system's voice packs. When unavailable, replies are not read aloud and everything else continues normally.
- Segmentation uses an energy-threshold VAD; in noisy environments a session may need to be restarted.
- There is currently no intermediate "speak first, confirm, then send" mode; recognized text is sent immediately.

### Dev Note

None.
