---
description: "Standalone continuous voice-conversation plugin: after one tap the microphone stays open, utterances are segmented on natural pauses and sent automatically, and replies are read aloud until the user speaks again."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-voice-conversation

English | [中文](README.zh.md)

## Summary

A standalone continuous voice-conversation plugin: after one tap on the microphone the listener stays open, utterances are segmented on natural pauses, recognized, and sent automatically; when the assistant's reply finishes it is read aloud, and the moment the user starts speaking the playback is interrupted.

It does not collide with the built-in voice-input plugin (`@deepseek-ai/dsh-experimental-client-ui-voice-input`):

- The built-in voice input owns `conversation.input.activity` (exclusive seat); this plugin owns the right control area `conversation.input.right` and the status bar `conversation.input.dock`.
- The built-in voice input is "press once, speak one utterance, get a draft"; this plugin is "always-on listening, automatic sending, spoken replies".
- Each holds its own `getUserMedia` stream and copy namespace, and neither references the other's runtime values.

## Usage

1. Enable the plugin in the plugin list (the desktop profile's `cordis.patch.yml` already inserts the `ui-voice-conversation` row).
2. A phone icon appears next to the model selector; click it and grant microphone permission to start listening.
3. After finishing a sentence, pause for about 0.7 seconds and the plugin recognizes and sends it automatically.
4. When the assistant's reply finishes it is read aloud; while it plays, just start speaking to interrupt and begin the next utterance.
5. Click the button again (or "End voice conversation" on the status bar) to exit.

Speech recognition reuses the existing `remote.speech` and requires the built-in voice-input bundle to be enabled with its model prepared; while it is not ready, the recognition-failure notice is shown.

## Model Experience

In a continuous voice conversation the model receives ordinary user messages (recognized text), with no extra protocol fields or tool calls. The voice layer works only in the browser:

- Recognized text goes through `inputActions.insertText` into the draft and is submitted immediately, so the model sees the same message as manual input.
- The model's reply is read aloud verbatim; playback does not change the message content and produces no new turn.
- When the input is busy (submitting or the previous turn is still answering), the plugin does not interject; it keeps the latest recognized text and continues listening.

## Known limitations

- Speech synthesis uses the browser's `speechSynthesis`; availability and voices depend on the operating system's voice packs. When unavailable, replies are not read aloud and everything else continues normally.
- Segmentation uses an energy-threshold VAD; in noisy environments a session may need to be restarted.
- There is currently no intermediate "speak first, confirm, then send" mode; recognized text is sent immediately.
