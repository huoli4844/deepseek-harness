---
description: "Browser audio capture, speech playback, VAD, and WAV encoding primitives shared by Client features."
kind: package-library
---
# @deepseek-ai/dsh-client-audio-runtime

English | [中文](README.zh.md)

## Summary

Client features can capture microphone audio, detect speech boundaries, play system speech, and encode WAV data through one browser-safe library. Conversation and avatar voice features use the same primitives while keeping their own request and cancellation behavior.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

## Use this package

<a id="use-this-package"></a>

Import the browser primitives from the package entry. The package does not mount a profile layer.

```ts client
import { ContinuousCapture, audioBase64 } from '@deepseek-ai/dsh-client-audio-runtime'
```

## Understand the implementation

<a id="understand-the-implementation"></a>

<details>
<summary>Implementation internals — click to expand</summary>

Microphone capture owns media-device access and audio decoding. The VAD classifies sampled audio levels, and the WAV helpers encode mono PCM data. Browser speech playback delegates to the voices available in the current environment. Feature packages decide when to capture, transcribe, or speak.

</details>

## Further Exploration

<a id="further-exploration"></a>

- [Continuous voice conversation](../../experimental/client-ui-voice-conversation/README.md)

## Model Experience

None, as the library provides browser audio primitives and registers nothing model-facing.

#### KV Cache effect

None; the library does not assemble or send model requests.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Microphone capture requires browser media APIs and user-granted access.
- System speech voices depend on the voices available in the browser or operating system.

### Dev Note

<a id="dev-note"></a>

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
