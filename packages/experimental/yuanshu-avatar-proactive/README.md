---
description: "Control spoken task counts, quiet hours and reminder priority for the active employee."
kind: "package-bundle"
---

# YuanShu avatar reminders

English | [中文](README.zh.md)

## Summary

After sign-in, the visible avatar reports the number of pending tasks when the list is nonempty. Reminders and spoken counts default to on. Speaking titles requires a separate opt-in. The settings respect existing preferences and support quiet hours across midnight in Beijing time.

## Table of Contents

- [Timing and access](#timing-and-access)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Timing and access

<a id="timing-and-access"></a>

The avatar checks for changes each minute except when hidden, during quiet hours or in voice conversation. Failed refreshes wait for the next check. It reports one priority group at a time, starting with overdue items, then items due within 24 hours, then newly added tasks. It deduplicates by employee, item, stage and deadline. Disabling avatar reminders restores the existing system notification policy.

Tenant plugins supply the list. The Host verifies the tenant and user through the login service. Employee-specific task files use `<tenant>-<user>/todos.json` under the provider directory. Shared files without an owner stay in place and require ownership confirmation before import.

<a id="model-experience"></a>
## Model Experience

### Task announcements

#### What the model sees

Notifications from `assistant.reminders` display and speak task information without submitting it to the active chat. The voice setting for sending questions to that chat does not redirect reminders.

#### Token effect

Checking for reminders adds no message tokens.

#### KV Cache effect

The active conversation prefix stays unchanged.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The base branch ships without a tenant task provider. Without one, the avatar has no task list to announce.

### Dev Note

None.
