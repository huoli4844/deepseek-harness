---
description: "Use the desktop avatar for voice questions, local wake words, spoken answers and captions."
kind: "package-bundle"
---

# YuanShu avatar voice conversations

English | [中文](README.zh.md)

## Summary

Click the avatar in the workbench or its window, speak and pause to submit. Click again to stop or drag to move it. The chat panel stays closed and existing drafts stay intact. Text chat has a separate control.

## Table of Contents

- [Start a conversation](#start-a-conversation)
- [Playback and captions](#playback-and-captions)
- [Local wake words](#local-wake-words)
- [Session and data flow](#session-and-data-flow)
- [Desktop verification](#desktop-verification)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Start a conversation

<a id="start-a-conversation"></a>

Enable voice input, prepare recognition, sign in and click the avatar or its voice control. Grant microphone access and wait for listening status. If registered and the window is visible, use `⌘⌥⇧V` on macOS or `Ctrl+Alt+Shift+V` on Windows. Clicking remains available if another app owns the shortcut.

A pause sends the question with a request for a conversational answer that starts with the conclusion. Chat hides this suffix but the session retains it. Clicking to stop or a minute of silence restores the local wake preference. Ending speech does not cancel submitted business requests.

Tests cover simulated two-turn conversations, clicks and dragging, response filtering, cancellation and identity changes. Check hardware, system voices, shortcut conflicts, echo, employee access and business confirmations on the desktop.

## Playback and captions

<a id="playback-and-captions"></a>

Captions default to off. When enabled, they show the current phrase and clear on cancellation, completion or user change. Speech skips code, tables and link addresses. The microphone track is muted during answers and reminders and for 0.9 seconds afterwards. Click to stop or wait for listening status before speaking.

On macOS the four portraits use Tingting, Eddy, Reed and Flo respectively. Custom avatars default to Tingting. Locally synthesized sentence WAV files are temporary. VRM models with `aa` use playback volume for mouth movement. Other platforms and failed synthesis fall back to available system voices. Microphone recordings are not written to disk.

Playback can prepare one additional sentence. Interrupting cancels it too. In both windows, check that speaker echo does not submit a question and that the next utterance submits once. Verify captions, mouth movement and voices.

## Local wake words

<a id="local-wake-words"></a>

The avatar waits for sign-in, local recognizer registration and cache checks. Hiding it cancels the wait. A saved opt-out remains effective.

1. Download and prepare local SenseVoice in voice input settings. Click-to-talk can use another recognizer.
2. After sign-in, a visible avatar normally keeps the microphone active for local wake detection. The toolbar saves the choice on this device. Clicking uses the click-to-talk settings.
3. Say the wake phrase alone. The default is “你好，元枢”. Wait for listening status. Detection resumes after 15 seconds without speech or 60 seconds of silence during conversation.
4. Say “结束对话” to return to standby or “关闭唤醒” to release the microphone. Hiding the avatar, leaving the page, switching accounts or encountering recognition errors stops listening. The saved preference applies when the avatar returns.

In avatar settings, save a phrase of 2–10 Chinese characters with Save or Enter. Avatars in this workbench share the local setting. A change takes effect immediately in standby without starting the microphone. Restore defaults to revert. Control commands are reserved.

Standby transcribes Chinese segments of up to four seconds locally. Matching ignores spaces and common punctuation. The default also accepts common homophones. Unmatched or overlapping segments are discarded. Questions after a wake use local recognition and the employee session. Standby audio is not saved and standby text stays outside the conversation. Anyone nearby can activate the avatar, so consider disabling wake detection in shared spaces.

Check quiet rooms, nearby conversations, music, speaker echo and similar phrases. Record false triggers, successful wakes, first-response latency and the microphone indicator after disabling detection.

## Session and data flow

<a id="session-and-data-flow"></a>

Choose a dedicated workspace, follow the current workspace or send clicked requests to the current chat. The last option defaults to off. When enabled, clicking binds to the visible main conversation. Switching workspace, conversation, center panel or avatar window while recording, recognizing or sending cancels the turn and prompts another click. Changing settings does not move existing sessions.

`yuanshu-avatar-3d` handles gestures and appearance. `yuanshu-voice-runtime` provides capture and playback through `ctx.voice`. The avatar voice plugin manages recognition, wake detection, captions, turns and voices. It shares audio primitives with `client-ui-voice-conversation`. `yuanshuAssistant` supplies the authorized session and `yuanshu-ai-assistant` handles text chat.

Click-to-talk uses the configured `remote.speech` service. Cloud recognition sends audio to that provider. Local recognition requires a prepared model. The plugin saves no microphone files, adds no HTTP routes and has no direct business database access. Normal session retention and sync apply to questions and replies. Only the completed response to the current question is spoken. Reasoning, tool arguments and earlier messages are skipped.

Tenant plugins provide their own tasks. The backend must enforce tenant and employee permissions. Writes, deletions and approvals still require manual A2UI review and a receipt. Open the business interface when a table, chart or confirmation is needed.

## Desktop verification

<a id="desktop-verification"></a>

1. Check conversation continuity, status changes and microphone release on permission denial, network loss, identity change or exit.
2. Check sentence order, initial playback delay, captions, lip sync, interruption and missing voices.
3. Test local wake detection with noise, echoes and multiple speakers, then turn it off and check microphone release.
4. Verify reminder privacy, navigation and revoked access in two isolated tenant fixtures.

<a id="model-experience"></a>
## Model Experience

### Spoken requests

#### What the model sees

The model receives recognized text and the current [`voicePrompt` instruction](src/client/session.ts). Standby transcripts are excluded.

#### Token effect

The submitted text and instruction count toward input tokens.

#### KV Cache effect

The suffix is part of the submitted message. Showing captions leaves the prefix unchanged.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Wake detection does not verify the speaker. Wait for listening status before asking a follow-up.

### Dev Note

None.
